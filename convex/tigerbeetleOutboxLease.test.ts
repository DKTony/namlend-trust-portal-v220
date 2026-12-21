import { convexTest } from 'convex-test';
import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import schema from './schema';
import { CLAIM_LEASE_MS, MAX_OUTBOX_ATTEMPTS } from './tigerbeetle/outbox';

const modules = import.meta.glob('./**/*.*s');

type OutboxFields = Partial<Doc<'tigerBeetleOutbox'>>;

async function seedEntry(t: ReturnType<typeof convexTest>, fields: OutboxFields = {}) {
  return t.run((ctx) =>
    ctx.db.insert('tigerBeetleOutbox', {
      eventType: 'REPAYMENT',
      sourceTable: 'paymentTransactions',
      sourceId: `src-${Math.random()}`,
      payload: {},
      status: 'pending',
      retryCount: 0,
      createdAt: Date.now(),
      ...fields,
    })
  );
}

function getEntry(t: ReturnType<typeof convexTest>, id: Id<'tigerBeetleOutbox'>) {
  return t.run((ctx) => ctx.db.get(id));
}

describe('TigerBeetle outbox claim lease', () => {
  test('takes over a claim whose worker died, counting it as an attempt', async () => {
    const t = convexTest(schema, modules);
    const stuck = await seedEntry(t, {
      status: 'processing',
      claimedAt: Date.now() - CLAIM_LEASE_MS - 60_000,
    });

    const batch = await t.mutation(internal.tigerbeetle.outbox.claimPendingEntries, {});

    expect(batch.map((e) => e._id)).toEqual([stuck]);
    const after = await getEntry(t, stuck);
    expect(after?.status).toBe('processing');
    expect(after?.retryCount).toBe(1);
    expect(after?.claimedAt).toBeGreaterThan(Date.now() - 5_000);
    expect(after?.lastError).toMatch(/claim expired/);
  });

  test('leaves a live claim alone', async () => {
    const t = convexTest(schema, modules);
    const live = await seedEntry(t, { status: 'processing', claimedAt: Date.now() - 60_000 });

    const batch = await t.mutation(internal.tigerbeetle.outbox.claimPendingEntries, {});

    expect(batch).toHaveLength(0);
    expect((await getEntry(t, live))?.retryCount).toBe(0);
  });

  test('starts the lease clock on a claim from before claim timestamps, without taking it', async () => {
    const t = convexTest(schema, modules);
    const legacy = await seedEntry(t, { status: 'processing' });

    const batch = await t.mutation(internal.tigerbeetle.outbox.claimPendingEntries, {});

    expect(batch).toHaveLength(0);
    const after = await getEntry(t, legacy);
    expect(after?.status).toBe('processing');
    expect(after?.claimedAt).toBeTypeOf('number');
  });

  test('parks an entry that keeps outliving its lease as dead_letter', async () => {
    const t = convexTest(schema, modules);
    const poison = await seedEntry(t, {
      status: 'processing',
      retryCount: MAX_OUTBOX_ATTEMPTS - 1,
      claimedAt: Date.now() - CLAIM_LEASE_MS - 60_000,
    });

    const batch = await t.mutation(internal.tigerbeetle.outbox.claimPendingEntries, {});

    expect(batch).toHaveLength(0);
    const after = await getEntry(t, poison);
    expect(after?.status).toBe('dead_letter');
    expect(after?.claimedAt).toBeUndefined();
  });

  test('failed rows still in backoff do not crowd out a row that is due', async () => {
    const t = convexTest(schema, modules);
    // 60 older rows in backoff — more than one batch — then one newer row that is due.
    for (let i = 0; i < 60; i++) {
      await seedEntry(t, { status: 'failed', retryCount: 1, nextRetryAt: Date.now() + 3_600_000 });
    }
    const due = await seedEntry(t, {
      status: 'failed',
      retryCount: 1,
      nextRetryAt: Date.now() - 1_000,
    });

    const batch = await t.mutation(internal.tigerbeetle.outbox.claimPendingEntries, {
      batchSize: 50,
    });

    expect(batch.map((e) => e._id)).toEqual([due]);
  });
});

describe('TigerBeetle outbox completion', () => {
  test('records shadow transfers with the completion, exactly once', async () => {
    const t = convexTest(schema, modules);
    const entry = await seedEntry(t);
    const [claimed] = await t.mutation(internal.tigerbeetle.outbox.claimPendingEntries, {});
    const transfers = [{ id: '12345678901234567890', amountCents: 12_550, code: 2001 }];

    const first = await t.mutation(internal.tigerbeetle.outbox.completeEntry, {
      entryId: entry,
      tbTransferIds: transfers.map((x) => x.id),
      claimedAt: claimed.claimedAt,
      transfers,
    });
    const replay = await t.mutation(internal.tigerbeetle.outbox.completeEntry, {
      entryId: entry,
      tbTransferIds: transfers.map((x) => x.id),
      claimedAt: claimed.claimedAt,
      transfers,
    });

    expect(first).toEqual({ applied: true });
    expect(replay).toEqual({ applied: false });
    expect((await getEntry(t, entry))?.status).toBe('completed');
    const recorded = await t.run((ctx) => ctx.db.query('tigerBeetleTransfers').collect());
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({ amount: 125.5, tbCode: 2001, outboxId: entry });
  });

  test('a worker whose claim was taken over cannot complete or fail the entry', async () => {
    const t = convexTest(schema, modules);
    const staleClaim = Date.now() - CLAIM_LEASE_MS - 60_000;
    const entry = await seedEntry(t, { status: 'processing', claimedAt: staleClaim });
    await t.mutation(internal.tigerbeetle.outbox.claimPendingEntries, {});

    const late = await t.mutation(internal.tigerbeetle.outbox.completeEntry, {
      entryId: entry,
      tbTransferIds: ['1'],
      claimedAt: staleClaim,
      transfers: [{ id: '1', amountCents: 100, code: 2001 }],
    });
    await t.mutation(internal.tigerbeetle.outbox.failEntry, {
      entryId: entry,
      errorMessage: 'late failure',
      claimedAt: staleClaim,
    });

    expect(late).toEqual({ applied: false });
    const after = await getEntry(t, entry);
    expect(after?.status).toBe('processing');
    expect(after?.lastError).not.toBe('late failure');
    expect(await t.run((ctx) => ctx.db.query('tigerBeetleTransfers').collect())).toHaveLength(0);
  });
});
