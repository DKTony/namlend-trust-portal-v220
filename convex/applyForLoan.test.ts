import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.*s');

type T = ReturnType<typeof convexTest>;
const TERMS = { principal: 5000, interestRate: 20, termMonths: 12, monthlyIncome: 9000 };

function asUser(t: T, userId: Id<'users'>) {
  return t.withIdentity({ subject: `${userId}|testsession` });
}

async function seedClient(t: T, kycStatus: 'pending' | 'verified') {
  return t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {});
    await ctx.db.insert('profiles', {
      userId,
      email: `${userId}@example.test`,
      kycStatus,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await ctx.db.insert('userRoles', { userId, role: 'client', createdAt: Date.now() });
    return userId;
  });
}

const loansOf = (t: T) => t.run((ctx) => ctx.db.query('loans').collect());
const countersOf = (t: T) => t.run((ctx) => ctx.db.query('sequenceCounters').collect());

describe('applyForLoan — create and submit in one step', () => {
  // Submission schedules credit scoring; fake timers keep that action from running.
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('a verified applicant gets one submitted loan with a loan number', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t, 'verified');

    const loanId = await asUser(t, client).mutation(api.loans.applyForLoan, TERMS);

    const loans = await loansOf(t);
    expect(loans).toHaveLength(1);
    expect(loans[0]).toMatchObject({ _id: loanId, status: 'submitted', principal: 5000 });
    expect(loans[0].loanNumber).toMatch(/-000001$/);
  });

  test('a failed submission leaves no draft behind and spends no loan number', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t, 'pending');

    await expect(asUser(t, client).mutation(api.loans.applyForLoan, TERMS)).rejects.toMatchObject({
      data: { code: 'KYC_REQUIRED' },
    });

    expect(await loansOf(t)).toHaveLength(0);
    expect(await countersOf(t)).toHaveLength(0);
  });

  test('submitting the same application twice returns the first loan', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t, 'verified');

    const first = await asUser(t, client).mutation(api.loans.applyForLoan, TERMS);
    const repeat = await asUser(t, client).mutation(api.loans.applyForLoan, TERMS);
    const different = await asUser(t, client).mutation(api.loans.applyForLoan, {
      ...TERMS,
      principal: 6000,
    });

    expect(repeat).toBe(first);
    expect(different).not.toBe(first);
    expect(await loansOf(t)).toHaveLength(2);
  });

  test('a draft abandoned by the old two-step flow is submitted, not duplicated', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t, 'verified');
    const orphan = await asUser(t, client).mutation(api.loans.createLoan, TERMS);

    const loanId = await asUser(t, client).mutation(api.loans.applyForLoan, {
      ...TERMS,
      purpose: 'School fees',
    });

    expect(loanId).toBe(orphan);
    const loans = await loansOf(t);
    expect(loans).toHaveLength(1);
    expect(loans[0]).toMatchObject({ status: 'submitted', purpose: 'School fees' });
  });

  test('regulatory limits still apply', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t, 'verified');

    await expect(
      asUser(t, client).mutation(api.loans.applyForLoan, { ...TERMS, interestRate: 33 })
    ).rejects.toMatchObject({ data: { code: 'REGULATORY_VIOLATION' } });
    expect(await loansOf(t)).toHaveLength(0);
  });
});
