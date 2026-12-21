import { convexTest } from 'convex-test';
import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import schema from './schema';
import { SWEEP_BATCH_SIZE } from './scheduled/dailyTasks';

const modules = import.meta.glob('./**/*.*s');
const DAY = 86_400_000;

async function seedLoan(t: ReturnType<typeof convexTest>) {
  return t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {});
    const now = Date.now();
    const loanId = await ctx.db.insert('loans', {
      userId,
      principal: 1000,
      interestRate: 20,
      termMonths: 12,
      status: 'active',
      outstandingBalance: 1000,
      totalPaid: 0,
      createdAt: now,
      updatedAt: now,
    });
    return { userId, loanId };
  });
}

async function seedInstallments(
  t: ReturnType<typeof convexTest>,
  loanId: Id<'loans'>,
  rows: Array<{ dueDate: number; status: Doc<'paymentSchedules'>['status'] }>
) {
  return t.run(async (ctx) => {
    const ids: Id<'paymentSchedules'>[] = [];
    for (const [i, row] of rows.entries()) {
      ids.push(
        await ctx.db.insert('paymentSchedules', {
          loanId,
          installmentNumber: i + 1,
          dueDate: row.dueDate,
          principalDue: 80,
          interestDue: 20,
          totalDue: 100,
          status: row.status,
          createdAt: Date.now(),
        })
      );
    }
    return ids;
  });
}

function statuses(t: ReturnType<typeof convexTest>, ids: Id<'paymentSchedules'>[]) {
  return t.run(async (ctx) => Promise.all(ids.map(async (id) => (await ctx.db.get(id))?.status)));
}

describe('nightly overdue sweep', () => {
  test('marks only past-due scheduled installments, one batch at a time', async () => {
    const t = convexTest(schema, modules);
    const { loanId } = await seedLoan(t);
    const now = Date.now();
    const ids = await seedInstallments(t, loanId, [
      { dueDate: now - 3 * DAY, status: 'scheduled' },
      { dueDate: now - 2 * DAY, status: 'scheduled' },
      { dueDate: now - 1 * DAY, status: 'scheduled' },
      { dueDate: now + 5 * DAY, status: 'scheduled' },
      { dueDate: now - 4 * DAY, status: 'partially_paid' },
      { dueDate: now - 9 * DAY, status: 'paid' },
    ]);

    const sweep = internal.scheduled.dailyTasks.markOverduePayments;
    expect(await t.mutation(sweep, { asOf: now, limit: 2 })).toBe(2);
    expect(await t.mutation(sweep, { asOf: now, limit: 2 })).toBe(1);
    expect(await t.mutation(sweep, { asOf: now, limit: 2 })).toBe(0);

    expect(await statuses(t, ids)).toEqual([
      'overdue',
      'overdue',
      'overdue',
      'scheduled', // not yet due
      'partially_paid', // sticky by design
      'paid',
    ]);
  });

  test('the daily run drains more than one batch and breaks lapsed promises', async () => {
    const t = convexTest(schema, modules);
    const { userId, loanId } = await seedLoan(t);
    const now = Date.now();
    const pastDue = SWEEP_BATCH_SIZE * 2 + 7;
    await seedInstallments(
      t,
      loanId,
      Array.from({ length: pastDue }, (_, i) => ({
        dueDate: now - (i + 1) * 1000,
        status: 'scheduled' as const,
      }))
    );
    const promises = await t.run(async (ctx) => {
      const base = {
        loanId,
        userId,
        amount: 100,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      };
      return {
        lapsed: await ctx.db.insert('promiseToPay', {
          ...base,
          promiseDate: now - DAY,
          status: 'pending',
        }),
        upcoming: await ctx.db.insert('promiseToPay', {
          ...base,
          promiseDate: now + DAY,
          status: 'pending',
        }),
        kept: await ctx.db.insert('promiseToPay', {
          ...base,
          promiseDate: now - DAY,
          status: 'kept',
        }),
      };
    });

    const result = await t.action(internal.scheduled.dailyTasks.runDailyTasks, {});

    expect(result.overdueCount).toBe(pastDue);
    expect(result.brokenPtpCount).toBe(1);
    const after = await t.run(async (ctx) => ({
      stillScheduled: (
        await ctx.db
          .query('paymentSchedules')
          .withIndex('by_status', (q) => q.eq('status', 'scheduled'))
          .collect()
      ).length,
      lapsed: (await ctx.db.get(promises.lapsed))?.status,
      upcoming: (await ctx.db.get(promises.upcoming))?.status,
      kept: (await ctx.db.get(promises.kept))?.status,
    }));
    expect(after).toEqual({
      stillScheduled: 0,
      lapsed: 'broken',
      upcoming: 'pending',
      kept: 'kept',
    });
  });
});
