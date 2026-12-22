/**
 * Daily maintenance tasks — runs at 02:00 UTC via crons.ts.
 * Replaces: supabase/functions/scheduled-tasks/index.ts
 *
 * Tasks (each runs even if an earlier one fails):
 *   1. Mark overdue payment schedules  — batched index sweep
 *   2. Check promise-to-pay deadlines   — batched index sweep
 *   3. Process notification queue
 */

import { v } from 'convex/values';
import { internal } from '../_generated/api';
import { type ActionCtx, internalAction, internalMutation } from '../_generated/server';

/**
 * Rows changed per transaction. Each sweep reads an index range of exactly the rows
 * it will change, so a batch stays far below Convex's per-mutation limits however
 * large the tables grow. (The previous version read the whole table in one mutation,
 * which fails outright once the table passes those limits.)
 */
export const SWEEP_BATCH_SIZE = 200;

/** Upper bound on batches per sweep, so a sweep can never spin until the action dies. */
const MAX_SWEEP_BATCHES = 1_000;

/**
 * Mark up to `limit` installments that are past due as overdue. Returns how many it
 * changed; changed rows leave the `scheduled` range, so calling again picks up the next.
 *
 * 'partially_paid' is deliberately NOT flipped to 'overdue' — the status is sticky so
 * payment progress stays visible. Consumers that surface overdue items
 * (getOverduePayments, collections, analytics) additionally check partially_paid rows
 * with dueDate < now.
 */
export const markOverduePayments = internalMutation({
  args: { asOf: v.number(), limit: v.optional(v.number()) },
  handler: async (ctx, { asOf, limit }) => {
    const due = await ctx.db
      .query('paymentSchedules')
      .withIndex('by_status_dueDate', (q) => q.eq('status', 'scheduled').lt('dueDate', asOf))
      .take(limit ?? SWEEP_BATCH_SIZE);
    for (const installment of due) {
      await ctx.db.patch(installment._id, { status: 'overdue' });
    }
    return due.length;
  },
});

/** Mark up to `limit` pending promises-to-pay whose date has passed as broken. */
export const checkPromiseToPay = internalMutation({
  args: { asOf: v.number(), limit: v.optional(v.number()) },
  handler: async (ctx, { asOf, limit }) => {
    const lapsed = await ctx.db
      .query('promiseToPay')
      .withIndex('by_status_promiseDate', (q) => q.eq('status', 'pending').lt('promiseDate', asOf))
      .take(limit ?? SWEEP_BATCH_SIZE);
    const now = Date.now();
    for (const promise of lapsed) {
      await ctx.db.patch(promise._id, { status: 'broken', updatedAt: now });
    }
    return lapsed.length;
  },
});

type Sweep =
  | typeof internal.scheduled.dailyTasks.markOverduePayments
  | typeof internal.scheduled.dailyTasks.checkPromiseToPay;

/** Run a batched sweep until a batch comes back short. Returns the total changed. */
async function drainSweep(ctx: ActionCtx, sweep: Sweep, asOf: number): Promise<number> {
  let total = 0;
  for (let batch = 0; batch < MAX_SWEEP_BATCHES; batch++) {
    const changed: number = await ctx.runMutation(sweep, { asOf, limit: SWEEP_BATCH_SIZE });
    total += changed;
    if (changed < SWEEP_BATCH_SIZE) return total;
  }
  throw new Error(
    `Sweep stopped after ${MAX_SWEEP_BATCHES} batches (${total} rows); the next run continues`
  );
}

/** Process the notification queue — dispatch pending items to SMS/WhatsApp. */
export const processNotificationQueue = internalAction({
  args: {},
  handler: async (ctx) => {
    console.log('[dailyTasks] Processing notification queue');

    // Claim a batch of pending notifications (marks them as "processing")
    const pending = await ctx.runMutation(internal.notifications.claimPendingNotifications, {
      limit: 50,
    });

    let processed = 0;
    let failed = 0;

    for (const item of pending) {
      try {
        const content = item.content ?? '';
        if (item.channel === 'sms' && item.recipient) {
          await ctx.runAction(internal.actions.sendSms.sendSms, {
            to: [item.recipient],
            message: content,
            category: 'general',
            userId: item.userId,
          });
        } else if (item.channel === 'whatsapp' && item.recipient) {
          await ctx.runAction(internal.actions.sendWhatsapp.sendWhatsappText, {
            to: item.recipient,
            text: content,
            userId: item.userId,
          });
        }
        // Mark as sent
        await ctx.runMutation(internal.notifications.updateQueuedNotificationStatus, {
          queueId: item._id,
          status: 'sent',
        });
        processed++;
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        await ctx.runMutation(internal.notifications.updateQueuedNotificationStatus, {
          queueId: item._id,
          status: 'failed',
          errorMessage: msg,
        });
        failed++;
      }
    }

    console.log(`[dailyTasks] Notification queue: ${processed} sent, ${failed} failed`);
    return { processed, failed };
  },
});

/**
 * Main daily tasks orchestrator — called by cron.
 *
 * Each task runs on its own: one failing no longer stops the others (before, an
 * overdue-sweep failure meant promises were never checked and notifications never
 * sent). Failures are collected and rethrown at the end so the cron run is still
 * reported as failed in the Convex dashboard.
 */
export const runDailyTasks = internalAction({
  args: {},
  handler: async (
    ctx
  ): Promise<{ overdueCount: number; brokenPtpCount: number; durationMs: number }> => {
    const startTime = Date.now();
    console.log('[dailyTasks] Starting daily maintenance at', new Date().toISOString());

    const failures: string[] = [];
    async function runTask<T>(name: string, task: () => Promise<T>, fallback: T): Promise<T> {
      try {
        return await task();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${name}: ${message}`);
        console.error(`[dailyTasks] ${name} failed:`, message);
        return fallback;
      }
    }

    const overdueCount = await runTask(
      'markOverduePayments',
      () => drainSweep(ctx, internal.scheduled.dailyTasks.markOverduePayments, startTime),
      0
    );
    console.log(`[dailyTasks] Marked ${overdueCount} installments as overdue`);

    const brokenPtpCount = await runTask(
      'checkPromiseToPay',
      () => drainSweep(ctx, internal.scheduled.dailyTasks.checkPromiseToPay, startTime),
      0
    );
    console.log(`[dailyTasks] Marked ${brokenPtpCount} promises as broken`);

    await runTask(
      'processNotificationQueue',
      () => ctx.runAction(internal.scheduled.dailyTasks.processNotificationQueue, {}),
      undefined
    );

    const durationMs = Date.now() - startTime;
    console.log(
      `[dailyTasks] Completed in ${durationMs}ms: ${overdueCount} overdue, ${brokenPtpCount} broken PTP`
    );

    if (failures.length > 0) {
      throw new Error(`[dailyTasks] ${failures.length} task(s) failed — ${failures.join('; ')}`);
    }
    return { overdueCount, brokenPtpCount, durationMs };
  },
});
