import { convexTest } from 'convex-test';
import { describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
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
      fee: 25,
      total: 525,
      duplicate: false,
    });
    const row = await t.run((ctx) => ctx.db.get(result.paymentId));
    expect(row).toMatchObject({ amount: 525, feesPaid: 25, status: 'pending' });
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

    expect(retry).toMatchObject({ paymentId: first.paymentId, total: 525, duplicate: true });
    expect(next.referenceNumber).toBe('OGFS-2026-000042-P02');
    const rows = await t.run((ctx) => ctx.db.query('paymentTransactions').collect());
    expect(rows).toHaveLength(2);
  });

  test('the fee comes from the PAYMENT_PROCESSING_FEE rule, and the quote matches', async () => {
    const t = convexTest(schema, modules);
    const client = await seedClient(t);
    const loanId = await seedLoan(t, client, { loanNumber: undefined });
    await t.run((ctx) =>
      ctx.db.insert('businessRules', {
        ruleCode: 'PAYMENT_PROCESSING_FEE',
        category: 'payments',
        displayName: 'Payment processing fee',
        valueType: 'number',
        value: '12.5',
        effectiveFrom: 0,
        version: 1,
        createdAt: Date.now(),
      })
    );

    const quote = await asUser(t, client).query(api.payments.getPaymentFeeQuote, {
      method: 'mobile_money',
    });
    const ipsQuote = await asUser(t, client).query(api.payments.getPaymentFeeQuote, {
      method: 'ips',
    });
    const result = await asUser(t, client).mutation(api.payments.submitRepayment, {
      loanId,
      amount: 100,
      method: 'mobile_money',
      idempotencyKey: 'attempt-0004',
    });

    expect(quote.fee).toBe(12.5);
    expect(ipsQuote.fee).toBe(0);
    expect(result).toMatchObject({ fee: 12.5, total: 112.5 });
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
