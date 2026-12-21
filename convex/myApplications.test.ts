/**
 * getMyApplications — the borrower's application tracker. Agreement progress is
 * covered in loanAgreements.test.ts, where the agreement fixtures live.
 */
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.*s');
type T = ReturnType<typeof convexTest>;
const DAY = 24 * 60 * 60_000;
const NOW = new Date('2026-12-01T08:00:00Z').getTime();

beforeEach(() => vi.useFakeTimers({ now: NOW }));
afterEach(() => vi.useRealTimers());

const as = (t: T, userId: Id<'users'>) => t.withIdentity({ subject: `${userId}|testsession` });

async function seedClient(t: T) {
  return t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {});
    await ctx.db.insert('userRoles', { userId, role: 'client', createdAt: NOW });
    return userId;
  });
}

async function seedLoan(
  t: T,
  userId: Id<'users'>,
  status: Doc<'loans'>['status'],
  extra: Partial<Doc<'loans'>> = {}
) {
  return t.run((ctx) =>
    ctx.db.insert('loans', {
      userId,
      principal: 5000,
      interestRate: 20,
      termMonths: 12,
      status,
      outstandingBalance: 5000,
      totalPaid: 0,
      createdAt: NOW - 40 * DAY,
      updatedAt: NOW - 40 * DAY,
      ...extra,
    })
  );
}

describe('getMyApplications', () => {
  test('shows open applications and recent outcomes, newest first', async () => {
    const t = convexTest(schema, modules);
    const me = await seedClient(t);

    const oldRejection = await seedLoan(t, me, 'rejected', { rejectedAt: NOW - 45 * DAY });
    const longRunning = await seedLoan(t, me, 'active', { disbursedAt: NOW - 60 * DAY });
    const paidOff = await seedLoan(t, me, 'paid_off');
    const justFunded = await seedLoan(t, me, 'funded', { disbursedAt: NOW - 2 * DAY });
    const rejected = await seedLoan(t, me, 'rejected', {
      rejectedAt: NOW - 3 * DAY,
      rejectionReason: 'Affordability below policy',
    });
    const draft = await seedLoan(t, me, 'draft');
    const inReview = await seedLoan(t, me, 'under_review');

    const ids = (await as(t, me).query(api.loans.getMyApplications, {})).map((a) => a.loanId);
    expect(ids).toEqual([inReview, draft, rejected, justFunded]);
    expect(ids).not.toContain(oldRejection);
    expect(ids).not.toContain(longRunning);
    expect(ids).not.toContain(paidOff);

    const [, , rejectedApp] = await as(t, me).query(api.loans.getMyApplications, {});
    expect(rejectedApp).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Affordability below policy',
      rejectedAt: NOW - 3 * DAY,
    });
  });

  test('dates each stage from the recorded status changes', async () => {
    const t = convexTest(schema, modules);
    const me = await seedClient(t);
    const loanId = await seedLoan(t, me, 'approved');
    await t.run(async (ctx) => {
      const move = (fromState: string, toState: string, timestamp: number) =>
        ctx.db.insert('stateTransitions', {
          entityType: 'loan',
          entityId: loanId,
          fromState,
          toState,
          timestamp,
        });
      await move('none', 'draft', NOW - 5 * DAY);
      await move('draft', 'submitted', NOW - 5 * DAY + 1000);
      await move('submitted', 'under_review', NOW - 4 * DAY);
      await move('under_review', 'approved', NOW - 1 * DAY);
      // A later, unrelated balance event must not move the approval date.
      await move('approved', 'approved', NOW);
    });

    const [app] = await as(t, me).query(api.loans.getMyApplications, {});
    expect(app).toMatchObject({
      submittedAt: NOW - 5 * DAY + 1000,
      reviewStartedAt: NOW - 4 * DAY,
      approvedAt: NOW - 1 * DAY,
      agreement: null,
    });
    expect(app.rejectionReason).toBeUndefined();
  });

  test("never returns another borrower's applications", async () => {
    const t = convexTest(schema, modules);
    const me = await seedClient(t);
    const someoneElse = await seedClient(t);
    await seedLoan(t, someoneElse, 'submitted');

    expect(await as(t, me).query(api.loans.getMyApplications, {})).toEqual([]);
    await expect(t.query(api.loans.getMyApplications, {})).rejects.toThrow();
  });
});
