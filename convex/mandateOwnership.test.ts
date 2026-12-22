/**
 * Who may act on a debit mandate (convex-test harness).
 *
 * A mandate lets the lender debit the debtor's account, so holding its ID must not be enough
 * to change it. Only the debtor can authorize one. The debtor, or staff of the lender that
 * owns it, can submit or revoke one. Two functions can make a mandate active, and each must
 * accept only its own starting status, or one side could do the other's step.
 *
 * Run: npm run test:convex
 */
import { convexTest, type TestConvex } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import type { Doc, Id, TableNames } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.*s');

type T = TestConvex<typeof schema>;
type Caller = ReturnType<T['withIdentity']>;

const as = (t: T, userId: Id<'users'>): Caller =>
  t.withIdentity({ subject: `${userId}|testsession` });

// Mutations schedule audit and event writes. Fake timers keep those from running after a
// test ends; the assertions below read the queue itself.
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// ---------------------------------------------------------------------------
// Fixtures. Every record belongs to lender A.
// ---------------------------------------------------------------------------

type Person = 'debtor' | 'otherClient' | 'staffA' | 'staffB' | 'unboundStaff';

interface World extends Record<Person, Id<'users'>> {
  lenderA: Id<'institutions'>;
  lenderB: Id<'institutions'>;
}

async function seedWorld(t: T): Promise<World> {
  return t.run(async (ctx) => {
    const now = Date.now();
    const lender = (code: string) =>
      ctx.db.insert('institutions', {
        name: code,
        shortCode: code,
        type: 'lender',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });
    const user = async (role: 'client' | 'loan_officer', institutionId?: Id<'institutions'>) => {
      const userId = await ctx.db.insert('users', {});
      await ctx.db.insert('userRoles', { userId, role, institutionId, createdAt: now });
      return userId;
    };
    const lenderA = await lender('LENDERA');
    const lenderB = await lender('LENDERB');
    return {
      lenderA,
      lenderB,
      debtor: await user('client', lenderA),
      otherClient: await user('client', lenderA),
      staffA: await user('loan_officer', lenderA),
      staffB: await user('loan_officer', lenderB),
      // A staff account created before accounts were bound to a lender.
      unboundStaff: await user('loan_officer'),
    };
  });
}

const seedLoan = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('loans', {
      userId: w.debtor,
      institutionId: w.lenderA,
      principal: 5000,
      interestRate: 24,
      termMonths: 3,
      status: 'active',
      outstandingBalance: 5000,
      totalPaid: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

async function seedMandate(
  t: T,
  w: World,
  status: Doc<'mandates'>['status'],
  { linkedToLoan = true } = {}
) {
  const loanId = linkedToLoan ? await seedLoan(t, w) : undefined;
  return t.run(async (ctx) =>
    ctx.db.insert('mandates', {
      mandateRef: 'MDT-TEST-1',
      mandateType: 'debit_order',
      status,
      debtorUserId: w.debtor,
      creditorEntityType: 'institution',
      creditorEntityId: w.lenderA,
      loanId,
      institutionId: w.lenderA,
      amount: 500,
      currency: 'NAD',
      frequency: 'monthly',
      collectionDay: 25,
      executionCount: 0,
      effectiveFrom: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
}

const seedExecution = (t: T, mandateId: Id<'mandates'>, institutionId: Id<'institutions'>) =>
  t.run(async (ctx) =>
    ctx.db.insert('mandateExecutions', {
      mandateId,
      institutionId,
      executionNumber: 1,
      amount: 500,
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

/** Turn the seeded loans and mandates into rows from before `institutionId` was stamped. */
const unstampRecords = (t: T) =>
  t.run(async (ctx) => {
    for (const table of ['loans', 'mandates'] as const) {
      for (const row of await ctx.db.query(table).collect()) {
        await ctx.db.patch(row._id, { institutionId: undefined });
      }
    }
  });

const unbindUser = (t: T, userId: Id<'users'>) =>
  t.run(async (ctx) => {
    const role = await ctx.db
      .query('userRoles')
      .withIndex('by_userId', (q) => q.eq('userId', userId))
      .first();
    await ctx.db.patch(role!._id, { institutionId: undefined });
  });

const FORBIDDEN = { data: { code: 'FORBIDDEN' } };
const INVALID_TRANSITION = { data: { code: 'INVALID_TRANSITION' } };

/** Every row in every table, plus the scheduler queue (audit and event writes). */
async function snapshot(t: T) {
  return t.run(async (ctx) => {
    const rows: Record<string, unknown[]> = {};
    for (const table of Object.keys(schema.tables) as TableNames[]) {
      const found = await ctx.db.query(table).collect();
      if (found.length) rows[table] = found;
    }
    rows._scheduled_functions = await ctx.db.system.query('_scheduled_functions').collect();
    return rows;
  });
}

/** The call is refused and neither a row nor a scheduled job is left behind. */
async function expectRefusedUntouched(
  t: T,
  call: () => Promise<unknown>,
  error: typeof FORBIDDEN = FORBIDDEN
) {
  const before = await snapshot(t);
  await expect(call()).rejects.toMatchObject(error);
  expect(await snapshot(t)).toEqual(before);
}

const statusOf = (t: T, mandateId: Id<'mandates'>) =>
  t.run(async (ctx) => (await ctx.db.get(mandateId))!.status);

// ---------------------------------------------------------------------------
// submitMandate, authorizeMandate, revokeMandate
// ---------------------------------------------------------------------------

interface LifecycleCase {
  name: string;
  from: Doc<'mandates'>['status'];
  to: Doc<'mandates'>['status'];
  call: (caller: Caller, mandateId: Id<'mandates'>) => Promise<unknown>;
}

const submit: LifecycleCase = {
  name: 'submitMandate',
  from: 'draft',
  to: 'pending_authorization',
  call: (c, mandateId) => c.mutation(api.ontology.mandates.submitMandate, { mandateId }),
};
const authorize: LifecycleCase = {
  name: 'authorizeMandate',
  from: 'pending_authorization',
  to: 'active',
  call: (c, mandateId) =>
    c.mutation(api.ontology.mandates.authorizeMandate, {
      mandateId,
      authorizedVia: 'otp_confirmation',
    }),
};
const revoke: LifecycleCase = {
  name: 'revokeMandate',
  from: 'active',
  to: 'revoked',
  call: (c, mandateId) =>
    c.mutation(api.ontology.mandates.revokeMandate, { mandateId, reason: 'Account closed' }),
};

describe.each([submit, authorize, revoke].map((c) => [c.name, c] as const))(
  '%s',
  (_name, { from, to, call }) => {
    test('works for the debtor', async () => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, from);

      await call(as(t, w.debtor), mandateId);
      expect(await statusOf(t, mandateId)).toBe(to);
    });

    test.each(['otherClient', 'staffB'] as const)(
      'refuses %s and writes nothing',
      async (person) => {
        const t = convexTest(schema, modules);
        const w = await seedWorld(t);
        const mandateId = await seedMandate(t, w, from);

        await expectRefusedUntouched(t, () => call(as(t, w[person]), mandateId));
      }
    );

    test('checks the caller before the status, so a stranger cannot probe it', async () => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, 'expired');

      await expectRefusedUntouched(t, () => call(as(t, w.otherClient), mandateId));
      await expectRefusedUntouched(t, () => call(as(t, w.debtor), mandateId), INVALID_TRANSITION);
    });
  }
);

describe('authorizeMandate is the debtor’s own act', () => {
  test.each(['staffA', 'unboundStaff'] as const)(
    'refuses %s and writes nothing',
    async (person) => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, authorize.from);

      await expectRefusedUntouched(t, () => authorize.call(as(t, w[person]), mandateId));
    }
  );
});

const suspend: LifecycleCase = {
  name: 'suspendMandate',
  from: 'active',
  to: 'suspended',
  call: (c, mandateId) => c.mutation(api.ontology.mandates.suspendMandate, { mandateId }),
};
const reactivate: LifecycleCase = {
  name: 'reactivateMandate',
  from: 'suspended',
  to: 'active',
  call: (c, mandateId) => c.mutation(api.ontology.mandates.reactivateMandate, { mandateId }),
};

describe.each([submit, revoke, suspend, reactivate].map((c) => [c.name, c] as const))(
  '%s by staff',
  (_name, { from, to, call }) => {
    test.each(['staffA', 'unboundStaff'] as const)('works for %s', async (person) => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, from);

      await call(as(t, w[person]), mandateId);
      expect(await statusOf(t, mandateId)).toBe(to);
    });

    test('a mandate without a loan follows its own lender', async () => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, from, { linkedToLoan: false });

      await expectRefusedUntouched(t, () => call(as(t, w.staffB), mandateId));
      await call(as(t, w.staffA), mandateId);
      expect(await statusOf(t, mandateId)).toBe(to);
    });

    test('an unstamped mandate follows the debtor’s lender', async () => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, from);
      await unstampRecords(t);

      await expectRefusedUntouched(t, () => call(as(t, w.staffB), mandateId));
      await call(as(t, w.staffA), mandateId);
      expect(await statusOf(t, mandateId)).toBe(to);
    });

    test('an unstamped mandate without a loan follows the debtor’s lender too', async () => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, from, { linkedToLoan: false });
      await unstampRecords(t);

      await expectRefusedUntouched(t, () => call(as(t, w.staffB), mandateId));
      await call(as(t, w.staffA), mandateId);
      expect(await statusOf(t, mandateId)).toBe(to);
    });

    test('staff keep working when nothing identifies the lender', async () => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, from);
      await unstampRecords(t);
      await unbindUser(t, w.debtor);

      await call(as(t, w.staffA), mandateId);
      expect(await statusOf(t, mandateId)).toBe(to);
    });
  }
);

describe('each way to make a mandate active accepts one starting status', () => {
  const statuses = [
    'draft',
    'pending_authorization',
    'active',
    'suspended',
    'revoked',
    'expired',
  ] as const;

  test.each(statuses.filter((s) => s !== authorize.from))(
    'the debtor cannot authorize a mandate that is %s',
    async (status) => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, status);

      const call = (person: Person) => () => authorize.call(as(t, w[person]), mandateId);
      await expectRefusedUntouched(t, call('otherClient'));
      await expectRefusedUntouched(t, call('debtor'), INVALID_TRANSITION);
    }
  );

  test.each(statuses.filter((s) => s !== reactivate.from))(
    'staff cannot reactivate a mandate that is %s',
    async (status) => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mandateId = await seedMandate(t, w, status);

      const call = (person: Person) => () => reactivate.call(as(t, w[person]), mandateId);
      await expectRefusedUntouched(t, call('staffB'));
      await expectRefusedUntouched(t, call('staffA'), INVALID_TRANSITION);
      await expectRefusedUntouched(t, call('unboundStaff'), INVALID_TRANSITION);
    }
  );

  test('a mandate keeps the debtor’s authorization through a suspension', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const mandateId = await seedMandate(t, w, authorize.from);
    const read = () => t.run(async (ctx) => (await ctx.db.get(mandateId))!);

    await authorize.call(as(t, w.debtor), mandateId);
    const { authorizedAt } = await read();
    expect(authorizedAt).toBeTypeOf('number');

    vi.advanceTimersByTime(1000);
    await suspend.call(as(t, w.staffA), mandateId);
    await reactivate.call(as(t, w.staffA), mandateId);
    expect(await read()).toMatchObject({ status: 'active', authorizedAt });
  });
});

// ---------------------------------------------------------------------------
// createMandate
// ---------------------------------------------------------------------------

describe('createMandate on a loan', () => {
  const create = (caller: Caller, loanId: Id<'loans'>) =>
    caller.mutation(api.ontology.mandates.createMandate, {
      mandateType: 'debit_order',
      creditorEntityType: 'institution',
      creditorEntityId: 'LENDERA',
      loanId,
      amount: 500,
    });

  test.each([
    ['stamped', false],
    ['unstamped', true],
  ] as const)('%s loan: only the borrower and their lender can', async (_name, unstamped) => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const loanId = await seedLoan(t, w);
    if (unstamped) await unstampRecords(t);

    await expectRefusedUntouched(t, () => create(as(t, w.otherClient), loanId));
    await expectRefusedUntouched(t, () => create(as(t, w.staffB), loanId));
    for (const person of ['debtor', 'staffA'] as const) {
      const { mandateId } = await create(as(t, w[person]), loanId);
      const mandate = await t.run(async (ctx) => ctx.db.get(mandateId));
      expect(mandate).toMatchObject({ status: 'draft', debtorUserId: w.debtor });
    }
  });

  test('unstamped loan: a staff account not bound to a lender yet still can', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const loanId = await seedLoan(t, w);
    await unstampRecords(t);

    const { mandateId } = await create(as(t, w.unboundStaff), loanId);
    expect(await statusOf(t, mandateId)).toBe('draft');
  });
});

// ---------------------------------------------------------------------------
// mandateExecutions.ts reads
// ---------------------------------------------------------------------------

describe('getExecutionsByMandate', () => {
  const list = async (caller: Caller, mandateId: Id<'mandates'>) =>
    (await caller.query(api.ontology.mandateExecutions.getExecutionsByMandate, { mandateId }))
      .length;

  test('refuses clients and staff of another lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const mandateId = await seedMandate(t, w, 'active');
    await seedExecution(t, mandateId, w.lenderA);

    await expect(list(as(t, w.staffB), mandateId)).rejects.toMatchObject(FORBIDDEN);
    await expect(list(as(t, w.otherClient), mandateId)).rejects.toMatchObject(FORBIDDEN);
  });

  test('works for same-lender staff, unbound staff and rows without a lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const mandateId = await seedMandate(t, w, 'active');
    await seedExecution(t, mandateId, w.lenderA);

    expect(await list(as(t, w.staffA), mandateId)).toBe(1);
    expect(await list(as(t, w.unboundStaff), mandateId)).toBe(1);
    await unstampRecords(t);
    await unbindUser(t, w.debtor);
    expect(await list(as(t, w.staffA), mandateId)).toBe(1);
  });
});

test('getPendingExecutions follows the TENANCY_ENFORCEMENT switch, like the mandate lists', async () => {
  const t = convexTest(schema, modules);
  const w = await seedWorld(t);
  await seedExecution(t, await seedMandate(t, w, 'active'), w.lenderA);
  const count = async (person: Person) =>
    (await as(t, w[person]).query(api.ontology.mandateExecutions.getPendingExecutions, {})).length;

  // Switch off: unchanged, every lender's rows are listed.
  expect(await count('staffB')).toBe(1);

  await t.run(async (ctx) => {
    await ctx.db.insert('businessRules', {
      ruleCode: 'TENANCY_ENFORCEMENT',
      category: 'platform',
      displayName: 'Tenancy enforcement',
      valueType: 'boolean',
      value: 'true',
      version: 1,
      effectiveFrom: Date.now(),
      createdAt: Date.now(),
    });
  });
  expect(await count('staffA')).toBe(1);
  expect(await count('staffB')).toBe(0);

  // The cap of 100 counts the caller's own rows, not another lender's older ones.
  const foreign = await seedMandate(t, w, 'active');
  for (let i = 0; i < 100; i++) await seedExecution(t, foreign, w.lenderA);
  await seedExecution(t, foreign, w.lenderB);
  expect(await count('staffB')).toBe(1);
});
