/**
 * Staff may only act on records that belong to their own lender (convex-test harness).
 *
 * Being staff is not enough: every staff mutation that takes a record ID must resolve the
 * lender that owns the record and check the caller against it. Each mutation below is run
 * as staff of another lender (must be FORBIDDEN and leave the database untouched), as
 * same-lender staff (must still work), and against rows that predate `institutionId`.
 *
 * Run: npm run test:convex
 */
import { convexTest, type TestConvex } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import type { Id, TableNames } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.*s');

type T = TestConvex<typeof schema>;
type Caller = ReturnType<T['withIdentity']>;
type LoanStatus = 'submitted' | 'under_review' | 'approved' | 'active';

const as = (t: T, userId: Id<'users'>): Caller =>
  t.withIdentity({ subject: `${userId}|testsession` });

// Mutations schedule audit, event and notification writes. Fake timers keep those from
// running after a test ends; the assertions below read the queue itself.
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

interface World {
  lenderA: Id<'institutions'>;
  lenderB: Id<'institutions'>;
  /** Staff of lender A, which owns every seeded record. Admin, so admin-only calls work too. */
  staffA: Id<'users'>;
  /** Staff of lender B, who must never reach lender A's records. */
  staffB: Id<'users'>;
  /** A staff account created before accounts were bound to a lender. */
  unboundStaff: Id<'users'>;
  /** A colleague of staffA, for calls whose target is a staff account. */
  officerA: Id<'users'>;
  borrower: Id<'users'>;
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
    const user = async (
      role: 'client' | 'admin' | 'loan_officer',
      institutionId?: Id<'institutions'>
    ) => {
      const userId = await ctx.db.insert('users', {});
      await ctx.db.insert('profiles', {
        userId,
        email: `${userId}@example.test`,
        kycStatus: 'verified',
        createdAt: now,
        updatedAt: now,
      });
      await ctx.db.insert('userRoles', { userId, role, institutionId, createdAt: now });
      return userId;
    };
    const lenderA = await lender('LENDERA');
    const lenderB = await lender('LENDERB');
    return {
      lenderA,
      lenderB,
      staffA: await user('admin', lenderA),
      staffB: await user('admin', lenderB),
      unboundStaff: await user('admin'),
      officerA: await user('loan_officer', lenderA),
      borrower: await user('client', lenderA),
    };
  });
}

// ---------------------------------------------------------------------------
// Record builders. Everything belongs to lender A.
// ---------------------------------------------------------------------------

const seedLoan = (t: T, w: World, status: LoanStatus) =>
  t.run(async (ctx) => {
    const now = Date.now();
    return ctx.db.insert('loans', {
      userId: w.borrower,
      institutionId: w.lenderA,
      principal: 5000,
      interestRate: 24,
      termMonths: 3,
      status,
      outstandingBalance: 5000,
      totalPaid: 0,
      creditScore: 720,
      debtToIncomeRatio: 0.2,
      recommendation: 'approve',
      monthlyIncome: 15000,
      monthlyExpenses: 3000,
      createdAt: now,
      updatedAt: now,
    });
  });

async function seedDisbursement(
  t: T,
  w: World,
  status: 'pending' | 'completed',
  loanStatus: LoanStatus = 'approved'
) {
  const loanId = await seedLoan(t, w, loanStatus);
  return t.run(async (ctx) =>
    ctx.db.insert('disbursements', {
      loanId,
      userId: w.borrower,
      institutionId: w.lenderA,
      amount: 5000,
      method: 'bank_transfer',
      status,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
}

async function seedPayment(t: T, w: World, status: 'pending' | 'completed') {
  const loanId = await seedLoan(t, w, 'active');
  return t.run(async (ctx) =>
    ctx.db.insert('paymentTransactions', {
      loanId,
      userId: w.borrower,
      institutionId: w.lenderA,
      amount: 500,
      principalPaid: 500,
      method: 'bank_transfer',
      status,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
}

const seedCommunication = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('communications', {
      institutionId: w.lenderA,
      userId: w.borrower,
      sentBy: w.staffA,
      type: 'in_app',
      subject: 'Your loan',
      message: 'Please call us',
      status: 'failed',
      priority: 'medium',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

const seedTicket = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('supportTickets', {
      institutionId: w.lenderA,
      userId: w.borrower,
      subject: 'Statement',
      description: 'Please send my statement',
      category: 'account',
      priority: 'medium',
      status: 'open',
      responses: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

const seedConsent = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('consentRecords', {
      institutionId: w.lenderA,
      userId: w.borrower,
      consentType: 'credit_check',
      status: 'granted',
      grantedAt: Date.now(),
      description: 'Credit check consent',
      createdAt: Date.now(),
    })
  );

/** Large enough for the risk rules to flag it. */
const seedIpsTransaction = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('ipsTransactions', {
      institutionId: w.lenderA,
      userId: w.borrower,
      msgId: 'MSG-TEST-1',
      txType: 'credit_transfer',
      direction: 'outbound',
      status: 'pending',
      amount: 9500,
      currency: 'NAD',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

const ALIAS_ADDR = 'client@namlend';
const seedAlias = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('ipsAliasDirectory', {
      userId: w.borrower,
      addr: ALIAS_ADDR,
      entityType: 'PERSON',
      idType: 'MOBILE',
      idValue: '812345678',
      status: 'ACTIVE',
      cmId: 'CM-1',
      syncedWithIps: false,
      isDefault: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

const seedOnboarding = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('ipsOnboardingApplications', {
      userId: w.borrower,
      status: 'DEVICE_BINDING_REQUIRED',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

async function seedDispute(t: T, w: World) {
  const originalTxId = await seedIpsTransaction(t, w);
  return t.run(async (ctx) =>
    ctx.db.insert('ippDisputeCases', {
      caseId: 'IPP-TEST-1',
      originalTxId,
      caseType: 'complaint',
      status: 'opened',
      amount: 9500,
      currency: 'NAD',
      reasonDescription: 'Client disputes the debit',
      retentionUntil: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
}

async function seedAlert(t: T, w: World) {
  const transactionId = await seedIpsTransaction(t, w);
  return t.run(async (ctx) =>
    ctx.db.insert('ipsAlerts', {
      transactionId,
      alertType: 'ipp_risk_score',
      severity: 'warning',
      message: 'Large value',
      isResolved: false,
      createdAt: Date.now(),
    })
  );
}

async function seedRiskEvent(t: T, w: World) {
  const transactionId = await seedIpsTransaction(t, w);
  return t.run(async (ctx) =>
    ctx.db.insert('ippRiskEvents', {
      transactionId,
      score: 25,
      severity: 'low',
      decision: 'simulation',
      triggeredRules: ['large-value-near-limit'],
      reason: 'large-value-near-limit',
      status: 'open',
      createdAt: Date.now(),
    })
  );
}

async function seedListing(t: T, w: World) {
  const aliasId = await seedAlias(t, w);
  return t.run(async (ctx) =>
    ctx.db.insert('ippHandleListings', {
      userId: w.borrower,
      aliasId,
      addr: ALIAS_ADDR,
      listingType: 'hotlist',
      status: 'active',
      source: 'manual',
      reasonDescription: 'Suspected fraud',
      effectiveAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
}

async function seedReceipt(t: T, w: World) {
  const transactionId = await seedIpsTransaction(t, w);
  return t.run(async (ctx) =>
    ctx.db.insert('ippTransactionReceipts', {
      transactionId,
      userId: w.borrower,
      receiptNumber: 'IPR-TEST-1',
      terminalStatus: 'completed',
      amount: 9500,
      currency: 'NAD',
      direction: 'outbound',
      createdAt: Date.now(),
    })
  );
}

const seedAccount = (t: T, w: World, ownerId?: Id<'users'>) =>
  t.run(async (ctx) =>
    ctx.db.insert('accounts', {
      accountNumber: 'ACC-TEST-1',
      accountType: 'clearing',
      ownerId,
      productInstanceId: 'PRODUCT-1',
      balance: 0,
      currency: 'NAD',
      status: 'active',
      institutionId: w.lenderA,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );

async function seedScheduleRow(
  t: T,
  w: World,
  status: 'scheduled' | 'overdue' | 'partially_paid' = 'scheduled'
) {
  const loanId = await seedLoan(t, w, 'active');
  return t.run(async (ctx) =>
    ctx.db.insert('paymentSchedules', {
      loanId,
      institutionId: w.lenderA,
      installmentNumber: 1,
      dueDate: status === 'scheduled' ? Date.now() : Date.now() - 86_400_000,
      principalDue: 1600,
      interestDue: 100,
      totalDue: 1700,
      status,
      createdAt: Date.now(),
    })
  );
}

async function seedApproval(t: T, w: World) {
  const loanId = await seedLoan(t, w, 'under_review');
  return t.run(async (ctx) =>
    ctx.db.insert('approvalRequests', {
      entityType: 'loan',
      entityId: loanId,
      requestType: 'loan_application',
      status: 'pending',
      requestedBy: w.borrower,
      institutionId: w.lenderA,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
}

async function seedDecision(t: T, w: World) {
  const loanId = await seedLoan(t, w, 'approved');
  return t.run(async (ctx) =>
    ctx.db.insert('loanApprovals', {
      loanId,
      institutionId: w.lenderA,
      reviewedBy: w.staffA,
      decision: 'approved',
      createdAt: Date.now(),
    })
  );
}

const rescheduleRow = (w: World, loanId: Id<'loans'>) => ({
  loanId,
  userId: w.borrower,
  institutionId: w.lenderA,
  originalDueDate: '2026-12-25',
  requestedDate: '2027-01-15',
  reason: 'Salary date moved',
  status: 'pending' as const,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

async function seedReschedule(t: T, w: World) {
  const loanId = await seedLoan(t, w, 'active');
  return t.run(async (ctx) => ctx.db.insert('rescheduleRequests', rescheduleRow(w, loanId)));
}

async function seedApiLog(t: T, w: World) {
  const transactionId = await seedIpsTransaction(t, w);
  return t.run(async (ctx) =>
    ctx.db.insert('ipsApiLogs', {
      transactionId,
      method: 'POST',
      endpoint: '/ReqPay',
      createdAt: Date.now(),
    })
  );
}

const seedQueuedNotification = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('notificationQueue', {
      userId: w.borrower,
      channel: 'sms',
      status: 'pending',
      createdAt: Date.now(),
    })
  );

const seedComplianceReport = (t: T, w: World) =>
  t.run(async (ctx) =>
    ctx.db.insert('complianceReports', {
      institutionId: w.lenderA,
      reportType: 'user_activity',
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      generatedAt: Date.now(),
      generatedBy: w.staffA,
      reportData: {},
      status: 'completed',
    })
  );

async function seedPromise(t: T, w: World) {
  const loanId = await seedLoan(t, w, 'active');
  return t.run(async (ctx) =>
    ctx.db.insert('promiseToPay', {
      loanId,
      userId: w.borrower,
      institutionId: w.lenderA,
      amount: 500,
      promiseDate: Date.now(),
      status: 'pending',
      createdBy: w.staffA,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
}

async function seedReminder(t: T, w: World) {
  const loanId = await seedLoan(t, w, 'active');
  return t.run(async (ctx) =>
    ctx.db.insert('overdueReminders', {
      loanId,
      userId: w.borrower,
      institutionId: w.lenderA,
      channel: 'sms',
      daysOverdue: 5,
      amount: 500,
      status: 'pending',
      createdAt: Date.now(),
    })
  );
}

async function seedMandate(t: T, w: World, status: 'active' | 'suspended') {
  const loanId = await seedLoan(t, w, 'active');
  return t.run(async (ctx) =>
    ctx.db.insert('mandates', {
      mandateRef: 'MDT-TEST-1',
      mandateType: 'debit_order',
      status,
      debtorUserId: w.borrower,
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

const seedBankTransaction = (t: T, institutionId: Id<'institutions'>) =>
  t.run(async (ctx) =>
    ctx.db.insert('bankTransactions', {
      institutionId,
      externalId: 'BANK-1',
      transactionDate: '2026-12-01',
      amount: 500,
      status: 'unmatched',
      createdAt: Date.now(),
    })
  );

// ---------------------------------------------------------------------------
// Database snapshots
// ---------------------------------------------------------------------------

/** Every row in every table, plus the scheduler queue (audit, events, notifications). */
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

const TENANT_TABLES = [
  'accounts',
  'communications',
  'consentRecords',
  'ipsTransactions',
  'supportTickets',
  'loans',
  'disbursements',
  'paymentTransactions',
  'paymentSchedules',
  'approvalRequests',
  'promiseToPay',
  'overdueReminders',
  'mandates',
  'bankTransactions',
] as const;

/** Turn the seeded records into rows from before `institutionId` was stamped on write. */
const unstampRecords = (t: T) =>
  t.run(async (ctx) => {
    for (const table of TENANT_TABLES) {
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

const enforceTenancy = (t: T) =>
  t.run(async (ctx) => {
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

const FORBIDDEN = { data: { code: 'FORBIDDEN' } };

const unstamp = (t: T, id: unknown) =>
  t.run(async (ctx) => ctx.db.patch(id as Id<'loans'>, { institutionId: undefined }));

/** The call is refused and neither a row nor a scheduled job is left behind. */
async function expectRefusedUntouched(t: T, call: () => Promise<unknown>) {
  const before = await snapshot(t);
  await expect(call()).rejects.toMatchObject(FORBIDDEN);
  expect(await snapshot(t)).toEqual(before);
}

/** The call succeeds and really does something, so a refusal above is not vacuous. */
async function expectWrites(t: T, call: () => Promise<unknown>) {
  const before = await snapshot(t);
  await call();
  expect(await snapshot(t)).not.toEqual(before);
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

interface MutationCase {
  name: string;
  /** Seed lender A's record and return the call under test. */
  arrange: (t: T, w: World) => Promise<(caller: Caller) => Promise<unknown>>;
  /** Ledger event a successful call must enqueue, for the calls that move money. */
  ledgerEvent?: string;
  /** Not linked to a loan, so an unstamped row says nothing about its lender. */
  noLoan?: true;
}

const mutations: MutationCase[] = [
  // disbursements.ts
  {
    name: 'disbursements.initiateDisbursement',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'approved');
      return (c) =>
        c.mutation(api.disbursements.initiateDisbursement, {
          loanId,
          amount: 5000,
          method: 'bank_transfer',
        });
    },
  },
  {
    name: 'disbursements.processDisbursement',
    arrange: async (t, w) => {
      const disbursementId = await seedDisbursement(t, w, 'pending');
      return (c) => c.mutation(api.disbursements.processDisbursement, { disbursementId });
    },
  },
  {
    name: 'disbursements.completeDisbursement',
    ledgerEvent: 'DISBURSEMENT',
    arrange: async (t, w) => {
      const disbursementId = await seedDisbursement(t, w, 'pending');
      return (c) => c.mutation(api.disbursements.completeDisbursement, { disbursementId });
    },
  },
  {
    name: 'disbursements.failDisbursement',
    arrange: async (t, w) => {
      const disbursementId = await seedDisbursement(t, w, 'pending');
      return (c) =>
        c.mutation(api.disbursements.failDisbursement, { disbursementId, reason: 'Bounced' });
    },
  },
  {
    name: 'disbursements.reverseDisbursement',
    ledgerEvent: 'IPS_REVERSE',
    arrange: async (t, w) => {
      const disbursementId = await seedDisbursement(t, w, 'completed', 'active');
      return (c) =>
        c.mutation(api.disbursements.reverseDisbursement, { disbursementId, reason: 'Recalled' });
    },
  },

  // payments.ts
  {
    name: 'payments.completePayment',
    ledgerEvent: 'REPAYMENT',
    arrange: async (t, w) => {
      const paymentId = await seedPayment(t, w, 'pending');
      return (c) => c.mutation(api.payments.completePayment, { paymentId });
    },
  },
  {
    name: 'payments.failPayment',
    arrange: async (t, w) => {
      const paymentId = await seedPayment(t, w, 'pending');
      return (c) => c.mutation(api.payments.failPayment, { paymentId });
    },
  },
  {
    name: 'payments.reversePayment',
    ledgerEvent: 'REPAYMENT_REVERSAL',
    arrange: async (t, w) => {
      const paymentId = await seedPayment(t, w, 'completed');
      return (c) => c.mutation(api.payments.reversePayment, { paymentId });
    },
  },
  {
    name: 'payments.createPaymentSchedule',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'active');
      return (c) =>
        c.mutation(api.payments.createPaymentSchedule, {
          loanId,
          schedule: [
            {
              installmentNumber: 1,
              dueDate: Date.now(),
              principalDue: 1600,
              interestDue: 100,
              totalDue: 1700,
            },
          ],
        });
    },
  },
  {
    name: 'payments.markSchedulePaid',
    arrange: async (t, w) => {
      const scheduleId = await seedScheduleRow(t, w);
      return (c) => c.mutation(api.payments.markSchedulePaid, { scheduleId, paidAmount: 100 });
    },
  },

  // loans.ts
  {
    name: 'loans.moveToReview',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'submitted');
      return (c) => c.mutation(api.loans.moveToReview, { loanId });
    },
  },
  {
    name: 'loans.approveLoan',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'under_review');
      return (c) => c.mutation(api.loans.approveLoan, { loanId });
    },
  },
  {
    name: 'loans.rejectLoan',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'under_review');
      return (c) => c.mutation(api.loans.rejectLoan, { loanId, reason: 'Affordability' });
    },
  },
  {
    name: 'loans.batchUpdateLoanStatus',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'submitted');
      return (c) =>
        c.mutation(api.loans.batchUpdateLoanStatus, {
          loanIds: [loanId],
          newStatus: 'under_review',
        });
    },
  },

  // approvalWorkflow.ts
  ...(['approve', 'reject', 'escalate', 'withdraw'] as const).map(
    (action): MutationCase => ({
      name: `approvalWorkflow.processApprovalRequest (${action})`,
      arrange: async (t, w) => {
        const requestId = await seedApproval(t, w);
        return (c) =>
          c.mutation(api.approvalWorkflow.processApprovalRequest, { requestId, action });
      },
    })
  ),

  // collections.ts
  {
    name: 'collections.recordInteraction',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'active');
      return (c) =>
        c.mutation(api.collections.recordInteraction, {
          loanId,
          activityType: 'note',
          activityStatus: 'completed',
        });
    },
  },
  {
    name: 'collections.createPromiseToPay',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'active');
      return (c) =>
        c.mutation(api.collections.createPromiseToPay, {
          loanId,
          promiseDate: Date.now(),
          promiseAmount: 500,
        });
    },
  },
  {
    name: 'collections.markPromiseFulfilled',
    arrange: async (t, w) => {
      const ptpId = await seedPromise(t, w);
      return (c) => c.mutation(api.collections.markPromiseFulfilled, { ptpId });
    },
  },
  {
    name: 'collections.markReminderSent',
    arrange: async (t, w) => {
      const reminderId = await seedReminder(t, w);
      return (c) => c.mutation(api.collections.markReminderSent, { reminderId });
    },
  },

  // reconciliation.ts
  {
    name: 'reconciliation.matchTransaction',
    arrange: async (t, w) => {
      const paymentId = await seedPayment(t, w, 'completed');
      const transactionId = await seedBankTransaction(t, w.lenderA);
      return (c) =>
        c.mutation(api.reconciliation.matchTransaction, {
          transactionId,
          paymentId,
          matchConfidence: 100,
        });
    },
  },
  {
    name: 'reconciliation.disputeTransaction',
    noLoan: true,
    arrange: async (t, w) => {
      const transactionId = await seedBankTransaction(t, w.lenderA);
      return (c) =>
        c.mutation(api.reconciliation.disputeTransaction, { transactionId, reason: 'Unknown' });
    },
  },
  {
    name: 'reconciliation.excludeTransaction',
    noLoan: true,
    arrange: async (t, w) => {
      const transactionId = await seedBankTransaction(t, w.lenderA);
      return (c) =>
        c.mutation(api.reconciliation.excludeTransaction, { transactionId, reason: 'Bank fee' });
    },
  },

  // loanProcessing.ts
  {
    name: 'loanProcessing.retryLoanProcessing',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'submitted');
      return (c) => c.mutation(api.loanProcessing.retryLoanProcessing, { loanId });
    },
  },

  // communications.ts
  {
    name: 'communications.sendCommunication',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.communications.sendCommunication, {
        userId: w.borrower,
        type: 'in_app',
        subject: 'Your loan',
        message: 'Please call us',
      }),
  },
  {
    name: 'communications.resendCommunication',
    arrange: async (t, w) => {
      const communicationId = await seedCommunication(t, w);
      return (c) => c.mutation(api.communications.resendCommunication, { communicationId });
    },
  },

  // supportTickets.ts
  {
    name: 'supportTickets.createTicket',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.supportTickets.createTicket, {
        userId: w.borrower,
        subject: 'Statement',
        description: 'Please send my statement',
        category: 'account',
        priority: 'medium',
      }),
  },
  {
    name: 'supportTickets.addTicketResponse',
    arrange: async (t, w) => {
      const ticketId = await seedTicket(t, w);
      return (c) => c.mutation(api.supportTickets.addTicketResponse, { ticketId, message: 'Sent' });
    },
  },
  {
    name: 'supportTickets.resolveTicket',
    arrange: async (t, w) => {
      const ticketId = await seedTicket(t, w);
      return (c) => c.mutation(api.supportTickets.resolveTicket, { ticketId });
    },
  },
  {
    name: 'supportTickets.assignTicket',
    arrange: async (t, w) => {
      const ticketId = await seedTicket(t, w);
      return (c) => c.mutation(api.supportTickets.assignTicket, { ticketId });
    },
  },

  // users.ts
  {
    name: 'users.removeRole',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.users.removeRole, { targetUserId: w.officerA, role: 'loan_officer' }),
  },
  {
    name: 'users.deactivateUser',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.users.deactivateUser, { targetUserId: w.borrower, reason: 'Duplicate' }),
  },
  {
    name: 'users.adminUpdateProfile',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.users.adminUpdateProfile, {
        targetUserId: w.borrower,
        phone: '+264811234567',
      }),
  },

  // ippOperations.ts
  {
    name: 'ippOperations.createDisputeCase',
    arrange: async (t, w) => {
      const originalTxId = await seedIpsTransaction(t, w);
      return (c) =>
        c.mutation(api.ippOperations.createDisputeCase, {
          originalTxId,
          caseType: 'complaint',
          reasonDescription: 'Client disputes the debit',
        });
    },
  },
  {
    name: 'ippOperations.transitionDisputeCase',
    arrange: async (t, w) => {
      const disputeCaseId = await seedDispute(t, w);
      return (c) =>
        c.mutation(api.ippOperations.transitionDisputeCase, { disputeCaseId, status: 'rejected' });
    },
  },
  {
    name: 'ippOperations.resolveRiskEvent',
    arrange: async (t, w) => {
      const riskEventId = await seedRiskEvent(t, w);
      return (c) => c.mutation(api.ippOperations.resolveRiskEvent, { riskEventId });
    },
  },
  {
    name: 'ippOperations.createHandleListing',
    arrange: async (t, w) => {
      await seedAlias(t, w);
      return (c) =>
        c.mutation(api.ippOperations.createHandleListing, {
          addr: ALIAS_ADDR,
          listingType: 'blacklist',
          source: 'manual',
          reasonDescription: 'Suspected fraud',
        });
    },
  },
  {
    name: 'ippOperations.revokeHandleListing',
    arrange: async (t, w) => {
      const listingId = await seedListing(t, w);
      return (c) => c.mutation(api.ippOperations.revokeHandleListing, { listingId });
    },
  },

  // ips/*
  {
    name: 'ipsAlerts.resolveAlert',
    arrange: async (t, w) => {
      const alertId = await seedAlert(t, w);
      return (c) => c.mutation(api.ips.ipsAlerts.resolveAlert, { alertId });
    },
  },
  {
    name: 'ipsAliasDirectory.blockAlias',
    arrange: async (t, w) => {
      const aliasId = await seedAlias(t, w);
      return (c) => c.mutation(api.ips.ipsAliasDirectory.blockAlias, { aliasId });
    },
  },
  {
    name: 'ipsOnboarding.adminStartOnboarding',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.ips.ipsOnboarding.adminStartOnboarding, { userId: w.borrower }),
  },
  {
    name: 'ipsOnboarding.reviewOnboarding',
    arrange: async (t, w) => {
      const applicationId = await seedOnboarding(t, w);
      return (c) =>
        c.mutation(api.ips.ipsOnboarding.reviewOnboarding, { applicationId, decision: 'rejected' });
    },
  },

  // ontology/*, except mandates
  {
    name: 'consentRecords.withdrawConsent',
    arrange: async (t, w) => {
      const consentId = await seedConsent(t, w);
      return (c) => c.mutation(api.ontology.consentRecords.withdrawConsent, { consentId });
    },
  },
  {
    name: 'institutions.updateInstitution',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.ontology.institutions.updateInstitution, {
        institutionId: w.lenderA,
        contactPhone: '+264611234567',
      }),
  },
  {
    name: 'institutions.setInstitutionConfig',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.ontology.institutions.setInstitutionConfig, {
        institutionId: w.lenderA,
        key: 'max_loan_amount',
        value: 1,
      }),
  },
  {
    name: 'accounts.adminCreateAccount',
    arrange: async (_t, w) => (c) =>
      c.mutation(api.ontology.accounts.adminCreateAccount, {
        accountType: 'savings',
        ownerId: w.borrower,
      }),
  },

  // ontology/mandates.ts
  {
    name: 'mandates.suspendMandate',
    arrange: async (t, w) => {
      const mandateId = await seedMandate(t, w, 'active');
      return (c) => c.mutation(api.ontology.mandates.suspendMandate, { mandateId });
    },
  },
  {
    name: 'mandates.reactivateMandate',
    arrange: async (t, w) => {
      const mandateId = await seedMandate(t, w, 'suspended');
      return (c) => c.mutation(api.ontology.mandates.reactivateMandate, { mandateId });
    },
  },
];

describe.each(mutations.map((c) => [c.name, c] as const))('%s', (_name, c) => {
  const { arrange, ledgerEvent, noLoan } = c;

  test('refuses staff of another lender and writes nothing', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const call = await arrange(t, w);

    await expectRefusedUntouched(t, () => call(as(t, w.staffB)));
  });

  test('works for staff of the same lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const call = await arrange(t, w);

    await expectWrites(t, () => call(as(t, w.staffA)));

    const outbox = await t.run(async (ctx) => ctx.db.query('tigerBeetleOutbox').collect());
    expect(outbox.map((row) => row.eventType)).toEqual(ledgerEvent ? [ledgerEvent] : []);
  });

  test('still works for a staff account that is not bound to a lender yet', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const call = await arrange(t, w);

    await expectWrites(t, () => call(as(t, w.unboundStaff)));
  });

  test('rows without a lender: its own staff keep working', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const call = await arrange(t, w);
    await unstampRecords(t);
    await unbindUser(t, w.borrower);

    await expectWrites(t, () => call(as(t, w.staffA)));
  });

  if (noLoan) return;
  test('rows without a lender: the borrower’s lender still keeps others out', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const call = await arrange(t, w);
    await unstampRecords(t);

    await expectRefusedUntouched(t, () => call(as(t, w.staffB)));
  });
});

describe('choosing the lender that owns a record', () => {
  test('the loan decides when a payment carries another lender’s stamp', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const paymentId = await seedPayment(t, w, 'pending');
    await t.run(async (ctx) => ctx.db.patch(paymentId, { institutionId: w.lenderB }));

    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.payments.completePayment, { paymentId })
    );
    await expectWrites(t, () =>
      as(t, w.staffA).mutation(api.payments.completePayment, { paymentId })
    );
  });

  test('staff cannot approve their own loan at another lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const loanId = await seedLoan(t, w, 'under_review');
    await t.run(async (ctx) => ctx.db.patch(loanId, { userId: w.staffB }));

    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.loans.approveLoan, { loanId })
    );
  });

  test('a match needs both the bank transaction and the payment to be the caller’s', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const [foreignPayment, ownPayment] = [
      await seedPayment(t, w, 'completed'),
      await seedPayment(t, w, 'completed'),
    ];
    await t.run(async (ctx) => {
      const { loanId } = (await ctx.db.get(ownPayment))!;
      await ctx.db.patch(loanId, { institutionId: w.lenderB });
    });
    const foreignTransaction = await seedBankTransaction(t, w.lenderA);
    const ownTransaction = await seedBankTransaction(t, w.lenderB);
    const match = (transactionId: Id<'bankTransactions'>, paymentId: Id<'paymentTransactions'>) =>
      as(t, w.staffB).mutation(api.reconciliation.matchTransaction, {
        transactionId,
        paymentId,
        matchConfidence: 100,
      });

    await expectRefusedUntouched(t, () => match(ownTransaction, foreignPayment));
    await expectRefusedUntouched(t, () => match(foreignTransaction, ownPayment));
    await expectWrites(t, () => match(ownTransaction, ownPayment));
  });

  test('one loan of another lender stops the whole batch', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const foreign = await seedLoan(t, w, 'submitted');
    const own = await seedLoan(t, w, 'submitted');
    await t.run(async (ctx) => ctx.db.patch(own, { institutionId: w.lenderB }));

    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.loans.batchUpdateLoanStatus, {
        loanIds: [own, foreign],
        newStatus: 'under_review',
      })
    );
  });

  test('the lender is checked before the status, so nothing about the record leaks', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const paymentId = await seedPayment(t, w, 'completed');
    const disbursementId = await seedDisbursement(t, w, 'completed', 'active');
    const staffB = as(t, w.staffB);

    await expect(
      staffB.mutation(api.payments.completePayment, { paymentId })
    ).rejects.toMatchObject(FORBIDDEN);
    await expect(
      staffB.mutation(api.disbursements.processDisbursement, { disbursementId })
    ).rejects.toMatchObject(FORBIDDEN);
  });
});

describe('choosing the lender for a record about a person', () => {
  test('the client’s lender decides when a ticket was stamped by another lender’s staff', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const ticketId = await seedTicket(t, w);
    await t.run(async (ctx) => ctx.db.patch(ticketId, { institutionId: w.lenderB }));

    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.supportTickets.resolveTicket, { ticketId })
    );
    await expectWrites(t, () =>
      as(t, w.staffA).mutation(api.supportTickets.resolveTicket, { ticketId })
    );
  });

  test('the profile stamp decides when the role row has no lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    await unbindUser(t, w.borrower);
    await t.run(async (ctx) => {
      const profile = await ctx.db
        .query('profiles')
        .withIndex('by_userId', (q) => q.eq('userId', w.borrower))
        .first();
      await ctx.db.patch(profile!._id, { institutionId: w.lenderA });
    });

    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.users.deactivateUser, { targetUserId: w.borrower })
    );
    await expectWrites(t, () =>
      as(t, w.staffA).mutation(api.users.deactivateUser, { targetUserId: w.borrower })
    );
  });

  test('a reply cannot mark another lender’s message as answered', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const inReplyTo = await seedCommunication(t, w);

    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.communications.sendCommunication, {
        userId: w.staffB, // someone at the caller's own lender
        type: 'email',
        subject: 'Re: your loan',
        message: 'Thanks',
        inReplyTo,
      })
    );
  });

  test('a ticket cannot be handed to another lender’s staff', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const ticketId = await seedTicket(t, w);
    const assign = (assigneeId: Id<'users'>) =>
      as(t, w.staffA).mutation(api.supportTickets.assignTicket, { ticketId, assigneeId });

    await expectRefusedUntouched(t, () => assign(w.staffB));
    await expectWrites(t, () => assign(w.officerA));
  });

  test('clients can still withdraw their own consent, whatever lender it is stamped with', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const consentId = await seedConsent(t, w);
    await t.run(async (ctx) => ctx.db.patch(consentId, { institutionId: w.lenderB }));

    await expectWrites(t, () =>
      as(t, w.borrower).mutation(api.ontology.consentRecords.withdrawConsent, { consentId })
    );
  });

  test('the lender is checked before the status, so nothing about the consent leaks', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const consentId = await seedConsent(t, w);
    await t.run(async (ctx) => ctx.db.patch(consentId, { status: 'withdrawn' }));

    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.ontology.consentRecords.withdrawConsent, { consentId })
    );
  });

  test('an account cannot be opened under another lender’s name', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const open = (institutionId: Id<'institutions'>) =>
      as(t, w.staffB).mutation(api.ontology.accounts.adminCreateAccount, {
        accountType: 'clearing',
        institutionId,
      });

    await expectRefusedUntouched(t, () => open(w.lenderA));
    await expectWrites(t, () => open(w.lenderB));
  });

  test('a dispute with no transaction belongs to the lender whose staff raised it', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const disputeCaseId = await as(t, w.staffA).mutation(api.ippOperations.createDisputeCase, {
      caseType: 'complaint',
      amount: 100,
      reasonDescription: 'Raised by phone',
    });
    const alertId = await t.run(async (ctx) => (await ctx.db.query('ipsAlerts').first())!._id);
    const move = (caller: Id<'users'>) =>
      as(t, caller).mutation(api.ippOperations.transitionDisputeCase, {
        disputeCaseId,
        status: 'rejected',
      });

    await expectRefusedUntouched(t, () => move(w.staffB));
    await expectRefusedUntouched(t, () =>
      as(t, w.staffB).mutation(api.ips.ipsAlerts.resolveAlert, { alertId })
    );
    await expectWrites(t, () => move(w.staffA));
  });

  test('a listing for an unknown address belongs to the lender whose staff added it', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const listingId = await as(t, w.staffA).mutation(api.ippOperations.createHandleListing, {
      addr: 'stranger@elsewhere',
      listingType: 'hotlist',
      source: 'manual',
      reasonDescription: 'Reported by a client',
    });
    const revoke = (caller: Id<'users'>) =>
      as(t, caller).mutation(api.ippOperations.revokeHandleListing, { listingId });

    await expectRefusedUntouched(t, () => revoke(w.staffB));
    await expectWrites(t, () => revoke(w.staffA));
  });

  // The fraud rule names no author, and an inbound transfer may match no client.
  test('a listing the fraud rule added belongs to the lender of the transaction', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const transactionId = await seedIpsTransaction(t, w);
    const listingId = await seedListing(t, w);
    await t.run(async (ctx) => {
      await ctx.db.patch(transactionId, { userId: undefined });
      await ctx.db.patch(listingId, {
        userId: undefined,
        aliasId: undefined,
        source: 'fraud_rule',
        evidence: { transactionId },
      });
    });
    const revoke = (caller: Id<'users'>) =>
      as(t, caller).mutation(api.ippOperations.revokeHandleListing, { listingId });

    await expectRefusedUntouched(t, () => revoke(w.staffB));
    await expectWrites(t, () => revoke(w.staffA));
  });

  test('evidence typed in by staff does not hand their listing to another lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const transactionId = await seedIpsTransaction(t, w);
    const listingId = await as(t, w.staffB).mutation(api.ippOperations.createHandleListing, {
      addr: 'stranger@elsewhere',
      listingType: 'hotlist',
      source: 'fraud_rule',
      reasonDescription: 'Reported by a client',
      evidence: { transactionId },
    });
    const revoke = (caller: Id<'users'>) =>
      as(t, caller).mutation(api.ippOperations.revokeHandleListing, { listingId });

    await expectRefusedUntouched(t, () => revoke(w.staffA));
    await expectWrites(t, () => revoke(w.staffB));
  });

  test('a risk scan skips other lenders’ transactions and does not count them', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    await seedIpsTransaction(t, w);
    vi.advanceTimersByTime(1000);
    const scan = (caller: Id<'users'>) =>
      as(t, caller).mutation(api.ippOperations.runRiskScan, { limit: 1 });

    const before = await snapshot(t);
    expect(await scan(w.staffB)).toEqual({ scanned: 0, flagged: 0 });
    expect(await snapshot(t)).toEqual(before);

    await seedIpsTransaction(t, { ...w, lenderA: w.lenderB, borrower: w.staffB });
    expect(await scan(w.staffA)).toEqual({ scanned: 1, flagged: 1 });
    const events = await t.run(async (ctx) => ctx.db.query('ippRiskEvents').collect());
    expect(events.map((event) => event.userId)).toEqual([w.borrower]);
  });
});

// ---------------------------------------------------------------------------
// Reads by record ID
// ---------------------------------------------------------------------------

interface QueryCase {
  name: string;
  arrange: (t: T, w: World) => Promise<(caller: Caller) => Promise<unknown>>;
}

const queries: QueryCase[] = [
  {
    name: 'loans.getLoanWithHistory',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'active');
      return (c) => c.query(api.loans.getLoanWithHistory, { loanId });
    },
  },
  {
    name: 'approvalWorkflow.getApprovalRequest',
    arrange: async (t, w) => {
      const requestId = await seedApproval(t, w);
      return (c) => c.query(api.approvalWorkflow.getApprovalRequest, { requestId });
    },
  },
  {
    name: 'approvalWorkflow.getApprovalsByEntity',
    arrange: async (t, w) => {
      const requestId = await seedApproval(t, w);
      const entityId = await t.run(async (ctx) => (await ctx.db.get(requestId))!.entityId);
      return (c) => c.query(api.approvalWorkflow.getApprovalsByEntity, { entityId });
    },
  },
  {
    name: 'approvalWorkflow.getApprovalHistory',
    arrange: async (t, w) => {
      const requestId = await seedApproval(t, w);
      return (c) => c.query(api.approvalWorkflow.getApprovalHistory, { requestId });
    },
  },
  {
    name: 'collections.listInteractionsByLoan',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'active');
      return (c) => c.query(api.collections.listInteractionsByLoan, { loanId });
    },
  },
  {
    name: 'collections.listPromisesToPay (by loan)',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'active');
      return (c) => c.query(api.collections.listPromisesToPay, { loanId });
    },
  },
  {
    name: 'collections.listOverdueReminders (by loan)',
    arrange: async (t, w) => {
      const loanId = await seedLoan(t, w, 'active');
      return (c) => c.query(api.collections.listOverdueReminders, { loanId });
    },
  },
  {
    name: 'reconciliation.getBankTransaction',
    arrange: async (t, w) => {
      const transactionId = await seedBankTransaction(t, w.lenderA);
      return (c) => c.query(api.reconciliation.getBankTransaction, { transactionId });
    },
  },
  ...(['getReconciliationRun', 'getReconciliationStats'] as const).map(
    (fn): QueryCase => ({
      name: `reconciliation.${fn} (by run)`,
      arrange: async (t, w) => {
        const runId = await t.run(async (ctx) =>
          ctx.db.insert('reconciliationRuns', {
            institutionId: w.lenderA,
            periodStart: '2026-12-01',
            periodEnd: '2026-12-31',
            source: 'manual',
            status: 'pending',
            matchedCount: 0,
            unmatchedCount: 0,
            totalAmount: 0,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          })
        );
        return (c) => c.query(api.reconciliation[fn], { runId });
      },
    })
  ),
  {
    name: 'users.getUserRole',
    arrange: async (_t, w) => (c) => c.query(api.users.getUserRole, { userId: w.borrower }),
  },
  {
    name: 'consentRecords.getConsentsByUser',
    arrange: async (_t, w) => (c) =>
      c.query(api.ontology.consentRecords.getConsentsByUser, { userId: w.borrower }),
  },
  {
    name: 'institutions.getInstitutionConfig',
    arrange: async (_t, w) => (c) =>
      c.query(api.ontology.institutions.getInstitutionConfig, {
        institutionId: w.lenderA,
        key: 'max_loan_amount',
      }),
  },
  {
    name: 'institutions.getAllInstitutionConfig',
    arrange: async (_t, w) => (c) =>
      c.query(api.ontology.institutions.getAllInstitutionConfig, { institutionId: w.lenderA }),
  },
  {
    name: 'accounts.getAccount (no owner)',
    arrange: async (t, w) => {
      const accountId = await seedAccount(t, w);
      return (c) => c.query(api.ontology.accounts.getAccount, { accountId });
    },
  },
  {
    name: 'accounts.getAccount (owner, no lender stamp)',
    arrange: async (t, w) => {
      const accountId = await seedAccount(t, w, w.borrower);
      await unstampRecords(t);
      return (c) => c.query(api.ontology.accounts.getAccount, { accountId });
    },
  },
  {
    name: 'accounts.getAccountByNumber',
    arrange: async (t, w) => {
      await seedAccount(t, w, w.borrower);
      return (c) =>
        c.query(api.ontology.accounts.getAccountByNumber, { accountNumber: 'ACC-TEST-1' });
    },
  },
  {
    name: 'accounts.getAccountsByProductInstance',
    arrange: async (t, w) => {
      await seedAccount(t, w);
      return (c) =>
        c.query(api.ontology.accounts.getAccountsByProductInstance, {
          productInstanceId: 'PRODUCT-1',
        });
    },
  },
  {
    name: 'ipsApiLogs.getApiLogs (by transaction)',
    arrange: async (t, w) => {
      const transactionId = await seedIpsTransaction(t, w);
      return (c) => c.query(api.ips.ipsApiLogs.getApiLogs, { transactionId });
    },
  },
  {
    name: 'mandates.getMandate',
    arrange: async (t, w) => {
      const mandateId = await seedMandate(t, w, 'active');
      return (c) => c.query(api.ontology.mandates.getMandate, { mandateId });
    },
  },
  {
    name: 'mandates.getMandateByRef',
    arrange: async (t, w) => {
      await seedMandate(t, w, 'active');
      return (c) => c.query(api.ontology.mandates.getMandateByRef, { mandateRef: 'MDT-TEST-1' });
    },
  },
  {
    name: 'mandates.getMandatesByLoan',
    arrange: async (t, w) => {
      const mandateId = await seedMandate(t, w, 'active');
      const loanId = await t.run(async (ctx) => (await ctx.db.get(mandateId))!.loanId!);
      return (c) => c.query(api.ontology.mandates.getMandatesByLoan, { loanId });
    },
  },
];

describe.each(queries.map((c) => [c.name, c] as const))('%s', (_name, { arrange }) => {
  test('refuses staff of another lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const call = await arrange(t, w);

    await expect(call(as(t, w.staffB))).rejects.toMatchObject(FORBIDDEN);
  });

  test('works for same-lender staff, unbound staff and rows without a lender', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const call = await arrange(t, w);

    await expect(call(as(t, w.staffA))).resolves.toBeDefined();
    await expect(call(as(t, w.unboundStaff))).resolves.toBeDefined();
    await unstampRecords(t);
    await unbindUser(t, w.borrower);
    await expect(call(as(t, w.staffA))).resolves.toBeDefined();
  });
});

test('a client can still read their own account, and only their own', async () => {
  const t = convexTest(schema, modules);
  const w = await seedWorld(t);
  const accountId = await seedAccount(t, w, w.borrower);
  const read = (userId: Id<'users'>) =>
    as(t, userId).query(api.ontology.accounts.getAccount, { accountId });
  const otherClient = await t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {});
    await ctx.db.insert('userRoles', { userId, role: 'client', createdAt: Date.now() });
    return userId;
  });

  await expect(read(w.borrower)).resolves.toMatchObject({ _id: accountId });
  await expect(read(otherClient)).rejects.toMatchObject(FORBIDDEN);
  await unstampRecords(t);
  await expect(read(w.borrower)).resolves.toMatchObject({ _id: accountId });
  await expect(read(otherClient)).rejects.toMatchObject(FORBIDDEN);
});

test('a borrower can still read the approval request for their own loan', async () => {
  const t = convexTest(schema, modules);
  const w = await seedWorld(t);
  const requestId = await seedApproval(t, w);
  // Requests created by the scoring job name an admin as the requester, not the borrower.
  await t.run(async (ctx) => ctx.db.patch(requestId, { requestedBy: w.staffA }));

  const request = await as(t, w.borrower).query(api.approvalWorkflow.getApprovalRequest, {
    requestId,
  });
  expect(request?._id).toBe(requestId);
});

// ---------------------------------------------------------------------------
// Lists follow the TENANCY_ENFORCEMENT switch, like every other staff list
// ---------------------------------------------------------------------------

describe('staff lists that had no lender scope', () => {
  const seedFailure = (t: T, loanId: Id<'loans'>) =>
    t.run(async (ctx) =>
      ctx.db.insert('loanProcessingFailures', {
        loanId,
        stage: 'scoring',
        status: 'open',
        attemptCount: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    );

  type ListCase = { name: string; count: (caller: Caller, limit?: number) => Promise<number> };
  const limitedLists: ListCase[] = [
    {
      name: 'loanProcessing.listProcessingFailures',
      count: async (c, limit) =>
        (await c.query(api.loanProcessing.listProcessingFailures, { limit })).length,
    },
    {
      name: 'loanProcessing.listProcessingFailures (by status)',
      count: async (c, limit) =>
        (await c.query(api.loanProcessing.listProcessingFailures, { status: 'open', limit }))
          .length,
    },
    {
      name: 'loanProcessing.reconcileInFlightLoansForKycReadiness',
      count: async (c, limit) =>
        (await c.query(api.loanProcessing.reconcileInFlightLoansForKycReadiness, { limit }))
          .scanned,
    },
    {
      name: 'mandates.listMandates',
      count: async (c, limit) =>
        (await c.query(api.ontology.mandates.listMandates, { limit })).length,
    },
    {
      name: 'mandates.listMandates (by status)',
      count: async (c, limit) =>
        (await c.query(api.ontology.mandates.listMandates, { status: 'active', limit })).length,
    },
  ];
  const lists: ListCase[] = [
    ...limitedLists,
    {
      name: 'mandates.getDueMandates',
      count: async (c) => (await c.query(api.ontology.mandates.getDueMandates, {})).length,
    },
  ];

  test.each(lists.map((l) => [l.name, l] as const))('%s', async (_name, { count }) => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const loanId = await seedLoan(t, w, 'submitted');
    const mandateId = await seedMandate(t, w, 'active');
    await t.run(async (ctx) => ctx.db.patch(mandateId, { nextExecutionDate: Date.now() - 1 }));
    await seedFailure(t, loanId);

    // Switch off: unchanged, every lender's rows are listed.
    expect(await count(as(t, w.staffB))).toBe(1);

    await enforceTenancy(t);
    expect(await count(as(t, w.staffA))).toBe(1);
    expect(await count(as(t, w.staffB))).toBe(0);
  });

  // The limit must count the caller's own rows. Applied first, it lets a busier lender's
  // newer rows fill the page and hide the caller's.
  test.each(limitedLists.map((l) => [l.name, l] as const))(
    "%s: another lender's newer rows do not use up the limit",
    async (_name, { count }) => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const otherLender: World = { ...w, lenderA: w.lenderB, borrower: w.staffB };
      for (const world of [w, otherLender, otherLender]) {
        vi.advanceTimersByTime(1000);
        await seedMandate(t, world, 'active');
        await seedFailure(t, await seedLoan(t, world, 'submitted'));
      }
      await enforceTenancy(t);

      expect(await count(as(t, w.staffA), 1)).toBe(1);
      expect(await count(as(t, w.staffB), 1)).toBe(1);
      expect(await count(as(t, w.staffA), 10)).toBe(1);
      expect(await count(as(t, w.staffB), 10)).toBe(2);
    }
  );
});

type StaffList = {
  name: string;
  seed: (t: T, w: World) => Promise<unknown>;
  list: (caller: Caller, limit?: number) => Promise<unknown[]>;
};

/** Lists read through the table's own lender index, or by status. */
const INDEXED_LISTS: StaffList[] = [
  {
    name: 'loans.adminListLoans',
    seed: (t, w) => seedLoan(t, w, 'submitted'),
    list: (c, limit) => c.query(api.loans.adminListLoans, { limit }),
  },
  {
    name: 'loans.adminListLoans (by status)',
    seed: (t, w) => seedLoan(t, w, 'submitted'),
    list: (c, limit) => c.query(api.loans.adminListLoans, { status: 'submitted', limit }),
  },
  {
    name: 'payments.adminListPayments',
    seed: (t, w) => seedPayment(t, w, 'pending'),
    list: (c, limit) => c.query(api.payments.adminListPayments, { limit }),
  },
  {
    name: 'payments.adminListPayments (by status)',
    seed: (t, w) => seedPayment(t, w, 'pending'),
    list: (c, limit) => c.query(api.payments.adminListPayments, { status: 'pending', limit }),
  },
  {
    name: 'disbursements.adminListDisbursements',
    seed: (t, w) => seedDisbursement(t, w, 'pending'),
    list: (c, limit) => c.query(api.disbursements.adminListDisbursements, { limit }),
  },
  {
    name: 'disbursements.adminListDisbursements (by status)',
    seed: (t, w) => seedDisbursement(t, w, 'pending'),
    list: (c, limit) =>
      c.query(api.disbursements.adminListDisbursements, { status: 'pending', limit }),
  },
  {
    name: 'approvalWorkflow.adminListApprovals',
    seed: seedApproval,
    list: (c, limit) => c.query(api.approvalWorkflow.adminListApprovals, { limit }),
  },
  {
    name: 'approvalWorkflow.adminListApprovals (by status)',
    seed: seedApproval,
    list: (c, limit) =>
      c.query(api.approvalWorkflow.adminListApprovals, { status: 'pending', limit }),
  },
];

/** Every list whose rows are capped by a limit. */
const LIMITED_LISTS: StaffList[] = [
  ...INDEXED_LISTS,
  {
    name: 'collections.getCollectionsQueue (overdue)',
    seed: (t, w) => seedScheduleRow(t, w, 'overdue'),
    list: (c, limit) => c.query(api.collections.getCollectionsQueue, { limit }),
  },
  {
    name: 'collections.getCollectionsQueue (partially paid)',
    seed: (t, w) => seedScheduleRow(t, w, 'partially_paid'),
    list: (c, limit) => c.query(api.collections.getCollectionsQueue, { limit }),
  },
  {
    name: 'loanApprovals.adminListApprovalDecisions',
    seed: seedDecision,
    list: (c, limit) => c.query(api.loanApprovals.adminListApprovalDecisions, { limit }),
  },
  {
    name: 'ippOperations.listDisputeCases',
    seed: seedDispute,
    list: (c, limit) => c.query(api.ippOperations.listDisputeCases, { limit }),
  },
  {
    name: 'ippOperations.listDisputeCases (by status)',
    seed: seedDispute,
    list: (c, limit) => c.query(api.ippOperations.listDisputeCases, { status: 'opened', limit }),
  },
  {
    name: 'ippOperations.listRiskEvents',
    seed: seedRiskEvent,
    list: (c, limit) => c.query(api.ippOperations.listRiskEvents, { limit }),
  },
  {
    name: 'ippOperations.listRiskEvents (by status)',
    seed: seedRiskEvent,
    list: (c, limit) => c.query(api.ippOperations.listRiskEvents, { status: 'open', limit }),
  },
  {
    name: 'ippOperations.listHandleListings',
    seed: seedListing,
    list: (c, limit) => c.query(api.ippOperations.listHandleListings, { limit }),
  },
  {
    name: 'ippOperations.listHandleListings (by status)',
    seed: seedListing,
    list: (c, limit) => c.query(api.ippOperations.listHandleListings, { status: 'active', limit }),
  },
  {
    name: 'ippOperations.listReceipts',
    seed: seedReceipt,
    list: (c, limit) => c.query(api.ippOperations.listReceipts, { limit }),
  },
  {
    name: 'ipsAliasDirectory.adminListAliases',
    seed: seedAlias,
    list: (c, limit) => c.query(api.ips.ipsAliasDirectory.adminListAliases, { limit }),
  },
  {
    name: 'ipsAliasDirectory.adminListAliases (by status)',
    seed: seedAlias,
    list: (c, limit) =>
      c.query(api.ips.ipsAliasDirectory.adminListAliases, { status: 'ACTIVE', limit }),
  },
  {
    name: 'ipsAliasDirectory.getPendingSyncAliases',
    seed: seedAlias,
    list: (c, limit) => c.query(api.ips.ipsAliasDirectory.getPendingSyncAliases, { limit }),
  },
  {
    name: 'ipsOnboarding.adminListOnboarding',
    seed: seedOnboarding,
    list: (c, limit) => c.query(api.ips.ipsOnboarding.adminListOnboarding, { limit }),
  },
  {
    name: 'ipsApiLogs.getApiLogs',
    seed: seedApiLog,
    list: (c, limit) => c.query(api.ips.ipsApiLogs.getApiLogs, { limit }),
  },
  {
    name: 'consentRecords.listConsents',
    seed: seedConsent,
    list: (c, limit) => c.query(api.ontology.consentRecords.listConsents, { limit }),
  },
  {
    name: 'consentRecords.listConsents (by status)',
    seed: seedConsent,
    list: (c, limit) =>
      c.query(api.ontology.consentRecords.listConsents, { status: 'granted', limit }),
  },
  {
    name: 'accounts.listAccounts',
    seed: (t, w) => seedAccount(t, w, w.borrower),
    list: (c, limit) => c.query(api.ontology.accounts.listAccounts, { limit }),
  },
  {
    name: 'notifications.adminGetNotificationQueue',
    seed: seedQueuedNotification,
    list: (c, limit) => c.query(api.notifications.adminGetNotificationQueue, { limit }),
  },
  {
    name: 'audit.getComplianceReports',
    seed: seedComplianceReport,
    list: (c, limit) => c.query(api.audit.getComplianceReports, { limit }),
  },
];

/** Lists that return every matching row, or a fixed number of them. */
const WHOLE_LISTS: StaffList[] = [
  {
    name: 'collections.listRescheduleRequests',
    seed: seedReschedule,
    list: (c) => c.query(api.collections.listRescheduleRequests, {}),
  },
  {
    name: 'ipsAlerts.getActiveAlerts',
    seed: seedAlert,
    list: (c) => c.query(api.ips.ipsAlerts.getActiveAlerts, {}),
  },
];

const named = (lists: StaffList[]) => lists.map((l) => [l.name, l] as const);
/** The same world seen from lender B, so the builders seed that lender's rows. */
const worldOfB = (w: World): World => ({
  ...w,
  lenderA: w.lenderB,
  staffA: w.staffB,
  borrower: w.staffB,
});

describe('staff lists apply the lender scope before the limit', () => {
  const ids = (rows: unknown[]) => rows.map((row) => (row as { _id: string })._id);

  test.each(named([...LIMITED_LISTS, ...WHOLE_LISTS]))('%s', async (_name, { seed, list }) => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    await seed(t, w);

    // Switch off: unchanged, every lender's rows are listed.
    expect(await list(as(t, w.staffB))).toHaveLength(1);

    await enforceTenancy(t);
    expect(await list(as(t, w.staffA))).toHaveLength(1);
    expect(await list(as(t, w.staffB))).toHaveLength(0);
    expect(await list(as(t, w.unboundStaff))).toHaveLength(1);
  });

  test.each(named(LIMITED_LISTS))(
    "%s: another lender's rows do not use up the limit",
    async (_name, { seed, list }) => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const mine: unknown[] = [];
      // Lender B's rows are both newer and older than lender A's, whichever way the list sorts.
      for (const world of [worldOfB(w), w, worldOfB(w)]) {
        vi.advanceTimersByTime(1000);
        const id = await seed(t, world);
        if (world === w) mine.push(id);
      }

      // Switch off: the limit still counts every lender's rows.
      expect(await list(as(t, w.staffA), 1)).toHaveLength(1);
      expect(await list(as(t, w.staffA), 10)).toHaveLength(3);

      await enforceTenancy(t);
      expect(ids(await list(as(t, w.staffA), 1))).toEqual(mine);
      expect(await list(as(t, w.staffB), 1)).toHaveLength(1);
      expect(await list(as(t, w.staffA), 10)).toHaveLength(1);
      expect(await list(as(t, w.staffB), 10)).toHaveLength(2);
    }
  );

  // Rows from before lenders were stamped sit in another part of the index than stamped ones.
  test.each(named(INDEXED_LISTS))(
    '%s: rows with no lender are listed in order with the rest',
    async (_name, { seed, list }) => {
      const t = convexTest(schema, modules);
      const w = await seedWorld(t);
      const oldest = await seed(t, w);
      vi.advanceTimersByTime(1000);
      const unstamped = await seed(t, w);
      await unstamp(t, unstamped);
      vi.advanceTimersByTime(1000);
      const newest = await seed(t, w);

      const before = ids(await list(as(t, w.staffA), 10));
      expect(before).toEqual([newest, unstamped, oldest]);
      await enforceTenancy(t);
      expect(ids(await list(as(t, w.staffA), 10))).toEqual(before);
      expect(ids(await list(as(t, w.staffA), 2))).toEqual([newest, unstamped]);
      expect(ids(await list(as(t, w.staffB), 10))).toEqual([unstamped]);
    }
  );

  test("reschedule requests: 200 newer rows of another lender do not hide the caller's", async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const mine = await seedReschedule(t, w);
    vi.advanceTimersByTime(1000);
    const other = worldOfB(w);
    const loanId = await seedLoan(t, other, 'active');
    await t.run(async (ctx) => {
      for (let i = 0; i < 200; i++) {
        await ctx.db.insert('rescheduleRequests', rescheduleRow(other, loanId));
      }
    });
    await enforceTenancy(t);

    const rows = await as(t, w.staffA).query(api.collections.listRescheduleRequests, {});
    expect(ids(rows)).toEqual([mine]);
  });

  test('an API log with no transaction follows its own lender stamp', async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const logId = await seedApiLog(t, w);
    await t.run(async (ctx) =>
      ctx.db.patch(logId, { transactionId: undefined, institutionId: w.lenderA })
    );
    await enforceTenancy(t);
    const logs = (userId: Id<'users'>) => as(t, userId).query(api.ips.ipsApiLogs.getApiLogs, {});

    expect(await logs(w.staffA)).toHaveLength(1);
    expect(await logs(w.staffB)).toHaveLength(0);
  });

  test("the operations summary counts only the caller's lender", async () => {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    await seedDispute(t, w);
    await seedRiskEvent(t, w);
    await seedListing(t, w);
    await seedAlert(t, w);
    await seedReceipt(t, w);
    const all = {
      openDisputes: 1,
      openRiskEvents: 1,
      criticalRiskEvents: 0,
      activeListings: 1,
      unresolvedAlerts: 1,
      recentReceipts: 1,
    };
    const summary = (userId: Id<'users'>) =>
      as(t, userId).query(api.ippOperations.getOperationsSummary, {});

    expect(await summary(w.staffB)).toEqual(all);
    await enforceTenancy(t);
    expect(await summary(w.staffA)).toEqual(all);
    expect(await summary(w.staffB)).toEqual({
      openDisputes: 0,
      openRiskEvents: 0,
      criticalRiskEvents: 0,
      activeListings: 0,
      unresolvedAlerts: 0,
      recentReceipts: 0,
    });
  });
});

// ---------------------------------------------------------------------------
// Institution setup reaches across lenders, so no lender's own admin may run it
// ---------------------------------------------------------------------------

describe('institution setup needs a platform owner', () => {
  const setPlatformRole = (
    t: T,
    userId: Id<'users'>,
    platformRole: 'platform_owner' | 'platform_support',
    status: 'active' | 'suspended' = 'active'
  ) =>
    t.run(async (ctx) =>
      ctx.db.insert('platformAdmins', { userId, platformRole, status, createdAt: Date.now() })
    );

  const setup: Array<{ name: string; call: (caller: Caller, w: World) => Promise<unknown> }> = [
    {
      name: 'institutions.createInstitution',
      call: (c) =>
        c.mutation(api.ontology.institutions.createInstitution, {
          name: 'Lender C',
          shortCode: 'LENDERC',
          type: 'lender',
        }),
    },
    {
      name: 'institutions.backfillInstitutionId',
      call: (c, w) =>
        c.mutation(api.ontology.institutions.backfillInstitutionId, { institutionId: w.lenderA }),
    },
    {
      name: 'institutions.seedOgFinancialServices',
      call: (c) => c.mutation(api.ontology.institutions.seedOgFinancialServices, {}),
    },
  ];

  /** A world with an unstamped loan, so the backfill has something to claim. */
  async function arrange() {
    const t = convexTest(schema, modules);
    const w = await seedWorld(t);
    const loanId = await seedLoan(t, w, 'active');
    await unstamp(t, loanId);
    return { t, w, loanId };
  }

  test.each(setup.map((s) => [s.name, s] as const))(
    '%s: refused for lender admins and platform support',
    async (_name, { call }) => {
      const { t, w } = await arrange();
      await setPlatformRole(t, w.officerA, 'platform_support');
      // Support staff who are also a lender's admin gain nothing from holding both roles.
      await setPlatformRole(t, w.staffB, 'platform_support');

      for (const userId of [w.staffA, w.unboundStaff, w.officerA, w.staffB, w.borrower]) {
        await expectRefusedUntouched(t, () => call(as(t, userId), w));
      }
    }
  );

  test.each(setup.map((s) => [s.name, s] as const))(
    '%s: refused for a suspended platform owner',
    async (_name, { call }) => {
      const { t, w } = await arrange();
      await setPlatformRole(t, w.staffA, 'platform_owner', 'suspended');
      await expectRefusedUntouched(t, () => call(as(t, w.staffA), w));
    }
  );

  test.each(setup.map((s) => [s.name, s] as const))(
    '%s: a platform owner needs no lender role',
    async (_name, { call }) => {
      const { t, w } = await arrange();
      const owner = await t.run(async (ctx) => ctx.db.insert('users', {}));
      await setPlatformRole(t, owner, 'platform_owner');
      await expectWrites(t, () => call(as(t, owner), w));
    }
  );

  // A new deployment has no platform owner. The control-plane seed creates one, and needs
  // none of the three functions to have run first.
  test('the control-plane seed creates an owner who can then run them', async () => {
    const t = convexTest(schema, modules);
    const owner = await t.run(async (ctx) => {
      const userId = await ctx.db.insert('users', {});
      const now = Date.now();
      await ctx.db.insert('profiles', {
        userId,
        email: 'owner@example.test',
        kycStatus: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      return userId;
    });
    await t.mutation(internal.platform.seed.seedControlPlane, { ownerEmail: 'owner@example.test' });

    const institutionId = await as(t, owner).mutation(api.ontology.institutions.createInstitution, {
      name: 'Lender C',
      shortCode: 'LENDERC',
      type: 'lender',
    });
    await as(t, owner).mutation(api.ontology.institutions.backfillInstitutionId, { institutionId });
    expect(
      await as(t, owner).mutation(api.ontology.institutions.seedOgFinancialServices, {})
    ).toMatchObject({ alreadyExists: true });
  });
});
