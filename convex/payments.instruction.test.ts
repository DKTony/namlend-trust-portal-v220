import { convexTest } from 'convex-test';
import { describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { processingFeeFor } from './lib/paymentInstructions';
import schema from './schema';

const modules = import.meta.glob('./**/*.*s');

type T = ReturnType<typeof convexTest>;

function asUser(t: T, userId: Id<'users'>) {
  return t.withIdentity({ subject: `${userId}|testsession` });
}

async function seedClient(t: T) {
  return t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {});
    await ctx.db.insert('profiles', {
      userId,
      email: `${userId}@example.test`,
      kycStatus: 'verified',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await ctx.db.insert('userRoles', { userId, role: 'client', createdAt: Date.now() });
    return userId;
  });
}

async function seedLoan(t: T, userId: Id<'users'>, fields: { loanNumber?: string } = {}) {
  return t.run((ctx) =>
    ctx.db.insert('loans', {
      userId,
      loanNumber: 'OGFS-2026-000042',
      principal: 3000,
      interestRate: 20,
      termMonths: 6,
      status: 'active',
      outstandingBalance: 2000,
      totalPaid: 1000,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...fields,
    })
  );
}

describe('submitRepayment — borrower payment instructions', () => {
  test('records the fee the server decides and issues a quotable reference', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t);
    const loanId = await seedLoan(t, client);

    const result = await asUser(t, client).mutation(api.payments.submitRepayment, {
      loanId,
      amount: 500,
      method: 'bank_transfer',
      idempotencyKey: 'attempt-0001',
    });

    expect(result).toMatchObject({
      referenceNumber: 'OGFS-2026-000042-P01',
      amount: 500,
      fee: 12.5, // 2.5% of N$500
      total: 512.5,
      duplicate: false,
    });
    const row = await t.run((ctx) => ctx.db.get(result.paymentId));
    expect(row).toMatchObject({ amount: 512.5, feesPaid: 12.5, status: 'pending' });
    expect(row?.principalPaid).toBeUndefined(); // split is derived on completion
  });

  test('a retry of the same attempt returns the original instead of a second payment', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t);
    const loanId = await seedLoan(t, client);
    const args = { loanId, amount: 500, method: 'cash', idempotencyKey: 'attempt-0002' };

    const first = await asUser(t, client).mutation(api.payments.submitRepayment, args);
    const retry = await asUser(t, client).mutation(api.payments.submitRepayment, args);
    const next = await asUser(t, client).mutation(api.payments.submitRepayment, {
      ...args,
      idempotencyKey: 'attempt-0003',
    });

    expect(retry).toMatchObject({ paymentId: first.paymentId, total: 512.5, duplicate: true });
    expect(next.referenceNumber).toBe('OGFS-2026-000042-P02');
    const rows = await t.run((ctx) => ctx.db.query('paymentTransactions').collect());
    expect(rows).toHaveLength(2);
  });

  test('the fee rate and cap come from business rules, and the quote matches', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t);
    const loanId = await seedLoan(t, client, { loanNumber: undefined });
    await t.run(async (ctx) => {
      const rule = (ruleCode: string, value: string) =>
        ctx.db.insert('businessRules', {
          ruleCode,
          category: 'payments',
          displayName: ruleCode,
          valueType: 'number',
          value,
          effectiveFrom: 0,
          version: 1,
          createdAt: Date.now(),
        });
      await rule('PAYMENT_PROCESSING_FEE_PERCENT', '1');
      await rule('PAYMENT_PROCESSING_FEE_CAP', '30');
    });
    const quote = (method: string, amount?: number) =>
      asUser(t, client).query(api.payments.getPaymentFeeQuote, { method, amount });

    expect((await quote('mobile_money', 100)).fee).toBe(1);
    expect((await quote('mobile_money', 5000)).fee).toBe(30); // capped
    expect((await quote('mobile_money')).fee).toBe(0); // no amount yet
    expect((await quote('ips', 5000)).fee).toBe(0);

    const result = await asUser(t, client).mutation(api.payments.submitRepayment, {
      loanId,
      amount: 100,
      method: 'mobile_money',
      idempotencyKey: 'attempt-0004',
    });
    expect(result).toMatchObject({ fee: 1, total: 101 });
    expect(result.referenceNumber).toMatch(/^PAY-[A-Z0-9]{6}-P01$/);
  });

  test('rejects IPS, overpayment, and someone else’s loan', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t);
    const stranger = await seedClient(t);
    const loanId = await seedLoan(t, client);
    const base = { loanId, amount: 100, method: 'bank_transfer', idempotencyKey: 'attempt-0005' };

    await expect(
      asUser(t, client).mutation(api.payments.submitRepayment, { ...base, method: 'ips' })
    ).rejects.toMatchObject({ data: { code: 'VALIDATION_ERROR' } });
    await expect(
      asUser(t, client).mutation(api.payments.submitRepayment, { ...base, amount: 2000.01 })
    ).rejects.toMatchObject({ data: { code: 'VALIDATION_ERROR' } });
    await expect(
      asUser(t, stranger).mutation(api.payments.submitRepayment, base)
    ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });

    expect(await t.run((ctx) => ctx.db.query('paymentTransactions').collect())).toHaveLength(0);
  });
});

describe('processingFeeFor — 2.5% capped at N$50 by default', () => {
  const policy = { percent: 2.5, capNAD: 50 };

  test('charges the percentage, exact to the cent', () => {
    expect(processingFeeFor('bank_transfer', 756.5, policy)).toBe(18.91);
    expect(processingFeeFor('debit_order', 1000, policy)).toBe(25);
    expect(processingFeeFor('cash', 0.2, policy)).toBe(0.01); // half a cent rounds up
  });

  test('stops at the cap', () => {
    expect(processingFeeFor('mobile_money', 2000, policy)).toBe(50);
    expect(processingFeeFor('mobile_money', 250_000, policy)).toBe(50);
  });

  test('charges nothing for IPS, no amount, or a misconfigured rule', () => {
    expect(processingFeeFor('ips', 5000, policy)).toBe(0);
    expect(processingFeeFor('bank_transfer', 0, policy)).toBe(0);
    expect(processingFeeFor('bank_transfer', Number.NaN, policy)).toBe(0);
    expect(processingFeeFor('bank_transfer', 1000, { percent: -2, capNAD: 50 })).toBe(0);
    expect(processingFeeFor('bank_transfer', 1000, { percent: 2.5, capNAD: -1 })).toBe(0);
  });
});
