/**
 * TigerBeetle Outbox — enqueue, claim, complete, fail.
 * Used by financial mutations (disbursements.ts, payments.ts) to atomically
 * enqueue ledger events, then processed by the scheduled outbox worker.
 *
 * Pattern: outbox entry created in same mutation → cannot be lost.
 */

import { ConvexError, v } from 'convex/values';
import type { Id } from '../_generated/dataModel';
import { internalMutation, internalQuery, query } from '../_generated/server';
import { scheduleAuditEntry } from '../lib/audit';
import { assertPlatformSupport } from '../lib/platformAuth';

type ReconciliationClass = {
  safe: boolean;
  reason: string;
  sourceStatus?: string;
};

async function classifyDeadLetter(ctx: any, entry: any): Promise<ReconciliationClass> {
  const source = await ctx.db.get(entry.sourceId as any);
  const sourceStatus = source?.status as string | undefined;
  if (!source) return { safe: false, reason: 'source_missing' };

  if (entry.sourceTable === 'disbursements') {
    if (entry.eventType === 'DISBURSEMENT' && sourceStatus === 'completed') {
      return { safe: true, reason: 'completed_disbursement', sourceStatus };
    }
    if (entry.eventType === 'IPS_REVERSE' && ['failed', 'reversed'].includes(sourceStatus ?? '')) {
      return { safe: true, reason: 'terminal_disbursement_reversal', sourceStatus };
    }
    return { safe: false, reason: 'disbursement_not_terminal_consistent', sourceStatus };
  }

  if (entry.sourceTable === 'paymentTransactions') {
    return ['completed', 'reversed'].includes(sourceStatus ?? '')
      ? { safe: true, reason: 'terminal_payment', sourceStatus }
      : { safe: false, reason: 'payment_not_terminal_consistent', sourceStatus };
  }

  if (entry.sourceTable === 'ipsTransactions') {
    return ['completed', 'failed', 'reversed', 'timeout'].includes(sourceStatus ?? '')
      ? { safe: true, reason: 'terminal_ips_transaction', sourceStatus }
      : { safe: false, reason: 'ips_transaction_pending_or_processing', sourceStatus };
  }

  return { safe: false, reason: 'unsupported_source_type', sourceStatus };
}

async function buildReconciliationReport(ctx: any, limit?: number) {
  const deadLetters = await ctx.db
    .query('tigerBeetleOutbox')
    .withIndex('by_status', (q: any) => q.eq('status', 'dead_letter'))
    .order('asc')
    .take(Math.min(limit ?? 500, 1000));
  const classified = await Promise.all(
    deadLetters.map(async (entry: any) => ({
      entryId: entry._id,
      eventType: entry.eventType,
      sourceTable: entry.sourceTable,
      sourceId: entry.sourceId,
      ...(await classifyDeadLetter(ctx, entry)),
    }))
  );

  const completedDisbursements = await ctx.db
    .query('tigerBeetleOutbox')
    .withIndex('by_status', (q: any) => q.eq('status', 'completed'))
    .take(10000);
  const completedLinkedToFailed: Array<{
    entryId: string;
    sourceId: string;
    reason: string;
  }> = [];
  for (const entry of completedDisbursements) {
    if (entry.sourceTable !== 'disbursements' || entry.eventType !== 'DISBURSEMENT') continue;
    const source = await ctx.db.get(entry.sourceId as Id<'disbursements'>);
    if (source?.status === 'failed') {
      completedLinkedToFailed.push({
        entryId: String(entry._id),
        sourceId: entry.sourceId,
        reason: 'completed_ledger_evidence_linked_to_failed_disbursement',
      });
    }
  }

  const byReason = classified.reduce<Record<string, number>>((counts, item) => {
    counts[item.reason] = (counts[item.reason] ?? 0) + 1;
    return counts;
  }, {});
  return {
    scanned: deadLetters.length,
    safeToReplay: classified.filter((item) => item.safe).length,
    blockedForManualReview: classified.filter((item) => !item.safe).length,
    byReason,
    completedLinkedToFailed,
    items: classified,
  };
}

// ---------------------------------------------------------------------------
// Internal: used by tigerBeetleOutboxWorker scheduled action
// ---------------------------------------------------------------------------

/** Attempts (failures plus expired claims) before an entry is parked as dead_letter. */
export const MAX_OUTBOX_ATTEMPTS = 5;

/**
 * How long a claim may sit in `processing` before another worker takes it over.
 *
 * Must be longer than any single worker run can live — Convex kills actions at 10
 * minutes — so a worker that is still running never has its batch taken from it.
 * Taking over is safe for the ledger: transfer ids are derived deterministically from
 * the source id, so TigerBeetle rejects a second post of the same transfer, and
 * completeEntry below only applies for the claim that currently owns the row.
 */
export const CLAIM_LEASE_MS = 15 * 60_000;

/**
 * Claim a batch of entries for processing: abandoned claims first, then pending
 * entries, then failed entries whose backoff has elapsed.
 */
export const claimPendingEntries = internalMutation({
  args: { batchSize: v.optional(v.number()) },
  handler: async (ctx, { batchSize }) => {
    const now = Date.now();
    const limit = batchSize ?? 50;

    // 1. Recover claims left behind by a worker that died mid-batch. Without this a
    //    crash strands the row in `processing` forever and the shadow ledger drifts.
    const inFlight = await ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status', (q) => q.eq('status', 'processing'))
      .order('asc')
      .take(limit);
    const expired: typeof inFlight = [];
    for (const entry of inFlight) {
      if (entry.claimedAt === undefined) {
        // Claimed before claim timestamps existed. Start its lease now instead of
        // taking it over outright, in case the worker that holds it is still running.
        await ctx.db.patch(entry._id, { claimedAt: now });
        continue;
      }
      if (now - entry.claimedAt < CLAIM_LEASE_MS) continue;

      // An expired claim counts as an attempt, so an entry that keeps killing its
      // worker ends up in dead_letter instead of being retried forever.
      const retryCount = (entry.retryCount ?? 0) + 1;
      const lastError = `Worker claim expired after ${Math.round((now - entry.claimedAt) / 60_000)} min without completing`;
      if (retryCount >= MAX_OUTBOX_ATTEMPTS) {
        await ctx.db.patch(entry._id, {
          status: 'dead_letter',
          retryCount,
          lastError,
          claimedAt: undefined,
        });
        continue;
      }
      await ctx.db.patch(entry._id, { retryCount, lastError });
      expired.push({ ...entry, retryCount, lastError });
    }

    const pending = await ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status', (q) => q.eq('status', 'pending'))
      .order('asc')
      .take(limit);

    // Only failed rows that are due: reading the oldest N failed rows and filtering
    // afterwards let rows still in backoff crowd out rows ready to retry.
    const dueFailed = await ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status_nextRetryAt', (q) => q.eq('status', 'failed').lte('nextRetryAt', now))
      .order('asc')
      .take(limit);

    const batch = [...expired, ...pending, ...dueFailed].slice(0, limit);
    for (const entry of batch) {
      await ctx.db.patch(entry._id, { status: 'processing', claimedAt: now });
    }

    return batch.map((entry) => ({ ...entry, status: 'processing' as const, claimedAt: now }));
  },
});

/** True when `claimedAt` still names the claim that owns the row. */
function ownsClaim(
  entry: { status: string; claimedAt?: number },
  claimedAt: number | undefined
): boolean {
  if (entry.status !== 'processing') return false;
  // Callers from before claim tokens existed pass none; status alone guards them.
  return claimedAt === undefined || entry.claimedAt === claimedAt;
}

/**
 * Mark an entry as completed after a successful TigerBeetle post, and record its
 * shadow transfers in the same transaction so a crash can't leave one without the
 * other. A no-op when the claim was taken over, so a slow worker can never record a
 * second set of transfers for an entry another worker already finished.
 */
export const completeEntry = internalMutation({
  args: {
    entryId: v.id('tigerBeetleOutbox'),
    tbTransferIds: v.array(v.string()),
    claimedAt: v.optional(v.number()),
    transfers: v.optional(
      v.array(v.object({ id: v.string(), amountCents: v.number(), code: v.number() }))
    ),
  },
  handler: async (ctx, { entryId, tbTransferIds, claimedAt, transfers }) => {
    const entry = await ctx.db.get(entryId);
    if (!entry || !ownsClaim(entry, claimedAt)) return { applied: false };

    const now = Date.now();
    await ctx.db.patch(entryId, {
      status: 'completed',
      tbTransferIds,
      processedAt: now,
      claimedAt: undefined,
    });

    for (const transfer of transfers ?? []) {
      const tbId = BigInt(transfer.id);
      await ctx.db.insert('tigerBeetleTransfers', {
        tbTransferIdHigh: Number(tbId >> 64n),
        tbTransferIdLow: Number(tbId & 0xffffffffffffffffn),
        amount: transfer.amountCents / 100,
        tbLedger: 1,
        tbCode: transfer.code,
        sourceTable: entry.sourceTable,
        sourceId: entry.sourceId,
        outboxId: entryId,
        isPosted: true,
        userData128: entry.sourceId,
        createdAt: now,
      });
    }
    return { applied: true };
  },
});

/** Mark an entry as failed with exponential backoff retry scheduling. */
export const failEntry = internalMutation({
  args: {
    entryId: v.id('tigerBeetleOutbox'),
    errorMessage: v.string(),
    claimedAt: v.optional(v.number()),
  },
  handler: async (ctx, { entryId, errorMessage, claimedAt }) => {
    const entry = await ctx.db.get(entryId);
    if (!entry || !ownsClaim(entry, claimedAt)) return;

    const retryCount = (entry.retryCount ?? 0) + 1;
    // Exponential backoff: 2, 4, 8, 16 minutes
    const nextRetryMs = Math.pow(2, retryCount) * 60_000;
    const nextRetryAt = Date.now() + nextRetryMs;

    await ctx.db.patch(entryId, {
      status: retryCount >= MAX_OUTBOX_ATTEMPTS ? 'dead_letter' : 'failed',
      retryCount,
      nextRetryAt,
      lastError: errorMessage,
      claimedAt: undefined,
    });
  },
});

/** Reset a dead_letter entry for manual retry (admin only). */
export const resetDeadLetter = internalMutation({
  args: { entryId: v.id('tigerBeetleOutbox') },
  handler: async (ctx, { entryId }) => {
    const entry = await ctx.db.get(entryId);
    if (!entry) return;
    if (entry.status !== 'dead_letter' && entry.status !== 'failed') {
      // Only dead_letter or failed entries can be reset
      return;
    }
    await ctx.db.patch(entryId, {
      status: 'pending',
      retryCount: 0,
      nextRetryAt: undefined,
      lastError: undefined,
    });
  },
});

// ---------------------------------------------------------------------------
// Queries (global infrastructure monitoring; platform roles only)
// ---------------------------------------------------------------------------

export const getOutboxStats = query({
  args: {},
  handler: async (ctx) => {
    await assertPlatformSupport(ctx);
    const pending = await ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status', (q) => q.eq('status', 'pending'))
      .collect();
    const failed = await ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status', (q) => q.eq('status', 'failed'))
      .collect();
    const deadLetter = await ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status', (q) => q.eq('status', 'dead_letter'))
      .collect();

    return {
      pending: pending.length,
      failed: failed.length,
      deadLetter: deadLetter.length,
    };
  },
});

export const listDeadLetterEntries = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    await assertPlatformSupport(ctx);
    return ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status', (q) => q.eq('status', 'dead_letter'))
      .order('desc')
      .take(limit ?? 50);
  },
});

/** Read-only blast-radius report. It never mutates or compensates ledger state. */
export const getReconciliationReport = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    await assertPlatformSupport(ctx);
    return buildReconciliationReport(ctx, limit);
  },
});

/** Deployment-operator form used by the dry-run rollout. */
export const getReconciliationReportInternal = internalQuery({
  args: { limit: v.optional(v.number()) },
  handler: (ctx, { limit }) => buildReconciliationReport(ctx, limit),
});

/** Guarded replay: only source-terminal, internally consistent dead letters are requeued. */
export const requeueSafeDeadLetters = internalMutation({
  args: {
    dryRun: v.boolean(),
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, { dryRun, limit, cursor }) => {
    if (!dryRun && process.env.TIGERBEETLE_MODE !== 'shadow') {
      throw new ConvexError({
        code: 'SHADOW_MODE_REQUIRED',
        message: 'Safe replay is allowed only when TIGERBEETLE_MODE=shadow.',
      });
    }
    const page = await ctx.db
      .query('tigerBeetleOutbox')
      .withIndex('by_status', (q) => q.eq('status', 'dead_letter'))
      .order('asc')
      .paginate({ numItems: Math.min(limit ?? 200, 500), cursor: cursor ?? null });

    const classifications = await Promise.all(
      page.page.map(async (entry) => ({ entry, ...(await classifyDeadLetter(ctx, entry)) }))
    );
    const safe = classifications.filter((item) => item.safe);
    if (!dryRun) {
      for (const { entry } of safe) {
        await ctx.db.patch(entry._id, {
          status: 'pending',
          retryCount: 0,
          nextRetryAt: undefined,
          lastError: undefined,
        });
      }
      if (safe.length > 0) {
        scheduleAuditEntry(ctx, {
          entityType: 'tigerBeetleOutbox',
          entityId: 'requeueSafeDeadLetters',
          action: 'REQUEUE_TERMINAL_SHADOW_EVIDENCE',
          newState: {
            scanned: page.page.length,
            requeued: safe.length,
            blocked: classifications.length - safe.length,
          },
        });
      }
    }
    return {
      dryRun,
      scanned: page.page.length,
      safeToReplay: safe.length,
      blockedForManualReview: classifications.length - safe.length,
      byReason: classifications.reduce<Record<string, number>>((counts, item) => {
        counts[item.reason] = (counts[item.reason] ?? 0) + 1;
        return counts;
      }, {}),
      ids: safe.map(({ entry }) => String(entry._id)),
      continueCursor: page.continueCursor,
      isDone: page.isDone,
    };
  },
});
