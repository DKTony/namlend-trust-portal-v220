/**
 * Loan lifecycle — CRUD, status transitions, APR validation.
 * Replaces: loanService.ts + 8 Supabase RPCs.
 *
 * REGULATORY: Every loan creation/update validates APR <= 32% (Namibian law).
 * AUDIT: Every status change is fire-and-forget logged via scheduleAuditLog().
 */

import { GenericMutationCtx } from 'convex/server';
import { ConvexError, type ObjectType, v } from 'convex/values';
import { internal } from './_generated/api';
import type { DataModel, Doc, Id } from './_generated/dataModel';
import { internalMutation, mutation, query } from './_generated/server';
import { approveLoanCore } from './lib/approvalReadiness';
import { scheduleAuditEntry, scheduleAuditLog } from './lib/audit';
import {
  assertAdmin,
  assertAuthenticated,
  assertClient,
  assertOwner,
  assertOwnerOrTenantStaff,
  assertStaff,
  assertTenantStaff,
} from './lib/auth';
import { assertLoanWithinCreditPolicy } from './lib/creditPolicy';
import { DOMAIN_EVENTS, emitDomainEvent } from './lib/domainEvents';
import { emitEvent, generateCorrelationId } from './lib/eventEmitter';
import { assertCallerClientFeatureEnabled } from './lib/entitlements';
import { assertKycVerifiedForUser } from './lib/kyc';
import { cancelOpenAgreements } from './lib/agreement/service';
import { CLIENT_VISIBLE_STATUSES } from './lib/agreement/types';
import { allocateLoanNumber } from './lib/referenceNumbers';
import { APR_LIMIT, isValidAPR } from './lib/regulatory';
import { emitRelationship } from './lib/relationshipEmitter';
import {
  assertSameTenant,
  listForTenant,
  listNewestForTenant,
  resolveRecordInstitution,
  resolveWriteInstitution,
  tenantReadScope,
} from './lib/tenancy';
import { loanRecommendation, loanStatus } from './schema';

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** Client's own active loans. */
export const getMyLoans = query({
  args: {
    status: v.optional(v.string()),
  },
  handler: async (ctx, { status }) => {
    const userId = await assertClient(ctx);
    const q = ctx.db.query('loans').withIndex('by_userId', (q) => q.eq('userId', userId));

    const loans = await q.order('desc').collect();
    if (status) {
      return loans.filter((l) => l.status === status);
    }
    return loans;
  },
});

/** Statuses an application moves through before it becomes a running loan. */
const IN_PROGRESS_STATUSES = new Set(['draft', 'submitted', 'under_review', 'approved']);
const FUNDED_STATUSES = new Set(['funded', 'disbursed', 'active']);
/** How long a decided application stays on the tracker after its last step. */
const RECENTLY_DECIDED_MS = 30 * 24 * 60 * 60_000;
const RECENTLY_FUNDED_MS = 7 * 24 * 60 * 60_000;

/**
 * The borrower's applications with where each one stands: open applications, plus
 * ones rejected in the last 30 days or funded in the last 7, so the outcome is shown
 * before the application leaves the tracker.
 *
 * Built from the loans themselves, not from approval requests: requests are a staff
 * workflow, and their status does not follow the loan through approval, agreement
 * and disbursement.
 */
export const getMyApplications = query({
  args: {},
  handler: async (ctx) => {
    const userId = await assertClient(ctx);
    const now = Date.now();
    const loans = await ctx.db
      .query('loans')
      .withIndex('by_userId', (q) => q.eq('userId', userId))
      .order('desc')
      .take(50);

    const tracked = loans.filter((loan) => {
      if (IN_PROGRESS_STATUSES.has(loan.status)) return true;
      if (loan.status === 'rejected') {
        return now - (loan.rejectedAt ?? loan.updatedAt) < RECENTLY_DECIDED_MS;
      }
      if (FUNDED_STATUSES.has(loan.status)) {
        return loan.disbursedAt !== undefined && now - loan.disbursedAt < RECENTLY_FUNDED_MS;
      }
      return false;
    });

    return Promise.all(
      tracked.map(async (loan) => {
        // When each status was first reached. Written by scheduleAuditLog moments
        // after the change, so a just-moved loan may briefly lack its newest date.
        const transitions = await ctx.db
          .query('stateTransitions')
          .withIndex('by_entityId', (q) => q.eq('entityType', 'loan').eq('entityId', loan._id))
          .take(50);
        const reachedAt = (status: string) =>
          transitions
            .filter((t) => t.toState === status)
            .reduce<
              number | undefined
            >((first, t) => Math.min(first ?? t.timestamp, t.timestamp), undefined);

        const agreements = await ctx.db
          .query('loanAgreements')
          .withIndex('by_loanId', (q) => q.eq('loanId', loan._id))
          .collect();
        const agreement = agreements
          .filter((a) => CLIENT_VISIBLE_STATUSES.includes(a.status) && a.snapshot)
          .sort((a, b) => b.version - a.version)[0];

        return {
          loanId: loan._id,
          loanNumber: loan.loanNumber,
          principal: loan.principal,
          termMonths: loan.termMonths,
          monthlyPayment: loan.monthlyPayment,
          purpose: loan.purpose,
          status: loan.status,
          createdAt: loan.createdAt,
          submittedAt: reachedAt('submitted'),
          reviewStartedAt: reachedAt('under_review'),
          approvedAt: reachedAt('approved'),
          rejectedAt: loan.rejectedAt ?? reachedAt('rejected'),
          rejectionReason: loan.status === 'rejected' ? loan.rejectionReason : undefined,
          disbursedAt: loan.disbursedAt ?? reachedAt('funded'),
          agreement: agreement
            ? {
                status: agreement.status,
                acceptedAt: agreement.acceptance?.acceptedAt,
                canAccept:
                  ['sent', 'viewed'].includes(agreement.status) && loan.status === 'approved',
              }
            : null,
        };
      })
    );
  },
});

/** Authoritative aggregate across every funded/active loan owned by the caller. */
export const getMyPortfolioSummary = query({
  args: {},
  handler: async (ctx) => {
    const userId = await assertAuthenticated(ctx);
    const loans = await ctx.db
      .query('loans')
      .withIndex('by_userId', (q) => q.eq('userId', userId))
      .order('desc')
      .collect();
    const activeLoans = loans.filter((loan) => ['funded', 'active'].includes(loan.status));

    let nextInstallment:
      | {
          loanId: (typeof activeLoans)[number]['_id'];
          installmentId: string;
          dueDate: number;
          amountDue: number;
          installmentNumber: number;
        }
      | undefined;
    for (const loan of activeLoans) {
      const schedules = await ctx.db
        .query('paymentSchedules')
        .withIndex('by_loanId', (q) => q.eq('loanId', loan._id))
        .collect();
      for (const schedule of schedules) {
        if (!['scheduled', 'overdue', 'partially_paid'].includes(schedule.status)) continue;
        const amountDue = Math.max(0, schedule.totalDue - (schedule.paidAmount ?? 0));
        if (amountDue <= 0) continue;
        if (!nextInstallment || schedule.dueDate < nextInstallment.dueDate) {
          nextInstallment = {
            loanId: loan._id,
            installmentId: String(schedule._id),
            dueDate: schedule.dueDate,
            amountDue,
            installmentNumber: schedule.installmentNumber,
          };
        }
      }
    }

    return {
      outstandingPrincipal: activeLoans.reduce(
        (sum, loan) => sum + (loan.outstandingBalance ?? loan.principal),
        0
      ),
      activeLoanCount: activeLoans.length,
      latestCreditScore: loans.find((loan) => loan.creditScore !== undefined)?.creditScore,
      nextInstallment,
      calculatedAt: Date.now(),
    };
  },
});

/** Get a single loan by ID (owner or staff). */
export const getLoan = query({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    await assertOwnerOrTenantStaff(ctx, loan.userId, loan.institutionId);
    // Defense-in-depth: a staff member from another tenant cannot fetch this loan by id.
    assertSameTenant(await tenantReadScope(ctx), loan.institutionId);
    return loan;
  },
});

/** List all loans (staff only — admin dashboard). */
export const adminListLoans = query({
  args: {
    status: v.optional(loanStatus),
    userId: v.optional(v.id('users')),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { status, userId, limit }) => {
    await assertStaff(ctx);

    // Tenant scope (no-op while TENANCY_ENFORCEMENT is off; null-institution legacy rows
    // are treated as belonging to the caller's tenant during the backfill transition).
    let results = status
      ? await listForTenant(
          ctx,
          ctx.db
            .query('loans')
            .withIndex('by_status', (q) => q.eq('status', status))
            .order('desc'),
          limit ?? 100,
          (row) => row.institutionId
        )
      : await listNewestForTenant(
          ctx,
          ctx.db.query('loans').order('desc'),
          limit ?? 100,
          (institutionId) =>
            ctx.db
              .query('loans')
              .withIndex('by_institutionId', (q) => q.eq('institutionId', institutionId))
              .order('desc')
        );

    if (userId) {
      results = results.filter((l) => l.userId === userId);
    }

    // Enrich with profile names for admin display
    const enriched = await Promise.all(
      results.map(async (loan) => {
        const profile = await ctx.db
          .query('profiles')
          .withIndex('by_userId', (q) => q.eq('userId', loan.userId))
          .first();
        let applicantName = profile?.fullName || profile?.email?.split('@')[0];
        if (!applicantName) {
          // Profile row may not exist yet — fall back to the auth user doc
          const user = await ctx.db.get(loan.userId);
          applicantName = user?.name || user?.email?.split('@')[0];
        }
        return {
          ...loan,
          applicantName: applicantName || 'Unknown',
          applicantEmail: profile?.email,
        };
      })
    );
    return enriched;
  },
});

/** Get loan with full approval history (staff). */
export const getLoanWithHistory = query({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }) => {
    await assertStaff(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const institutionId = await resolveRecordInstitution(ctx, { loanId });
    if (institutionId) await assertTenantStaff(ctx, institutionId);
    assertSameTenant(await tenantReadScope(ctx), loan.institutionId);

    const approvals = await ctx.db
      .query('loanApprovals')
      .withIndex('by_loanId', (q) => q.eq('loanId', loanId))
      .order('desc')
      .collect();

    const disbursements = await ctx.db
      .query('disbursements')
      .withIndex('by_loanId', (q) => q.eq('loanId', loanId))
      .collect();

    return { loan, approvals, disbursements };
  },
});

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

/**
 * Create a new loan application.
 * REGULATORY: Rejects any APR > 32% (APR_LIMIT).
 */
/** Terms a borrower applies with — shared by createLoan and applyForLoan. */
const loanApplicationArgs = {
  principal: v.number(),
  interestRate: v.number(),
  termMonths: v.number(),
  purpose: v.optional(v.string()),
  monthlyPayment: v.optional(v.number()),
  productVersionId: v.optional(v.id('productVersions')),
  monthlyIncome: v.optional(v.number()),
  monthlyExpenses: v.optional(v.number()),
  existingDebt: v.optional(v.number()),
};
type LoanApplicationArgs = ObjectType<typeof loanApplicationArgs>;
type MutCtx = GenericMutationCtx<DataModel>;

/**
 * Validate application terms against regulation, credit policy and (if given) the
 * product version. Returns the institution the loan will belong to.
 */
async function validateLoanTerms(
  ctx: MutCtx,
  userId: Id<'users'>,
  args: LoanApplicationArgs
): Promise<Id<'institutions'> | undefined> {
  // --- REGULATORY GATE ---
  if (!isValidAPR(args.interestRate)) {
    throw new ConvexError({
      code: 'REGULATORY_VIOLATION',
      message: `Interest rate ${args.interestRate}% exceeds Namibian APR limit of ${APR_LIMIT}%. Loan rejected.`,
    });
  }

  if (args.principal <= 0) {
    throw new ConvexError({
      code: 'VALIDATION_ERROR',
      message: 'Principal amount must be positive.',
    });
  }

  if (args.termMonths < 1 || args.termMonths > 360) {
    throw new ConvexError({
      code: 'VALIDATION_ERROR',
      message: 'Term must be between 1 and 360 months.',
    });
  }

  const institutionId = await resolveWriteInstitution(ctx, { userId });
  await assertLoanWithinCreditPolicy(ctx, args, institutionId);

  // --- PRODUCT VALIDATION (Ontology Phase 6) ---
  // If a productVersionId is provided, validate loan params against product config.
  if (args.productVersionId) {
    const version = await ctx.db.get(args.productVersionId);
    if (!version) {
      throw new ConvexError({ code: 'NOT_FOUND', message: 'Product version not found.' });
    }
    if (!version.isCurrentVersion) {
      throw new ConvexError({
        code: 'INVALID_STATE',
        message: 'Cannot create loan against a superseded product version.',
      });
    }
    const cfg = version.config;
    if (cfg.minAmount && args.principal < cfg.minAmount) {
      throw new ConvexError({
        code: 'PRODUCT_VIOLATION',
        message: `Principal N$${args.principal} below product minimum N$${cfg.minAmount}.`,
      });
    }
    if (cfg.maxAmount && args.principal > cfg.maxAmount) {
      throw new ConvexError({
        code: 'PRODUCT_VIOLATION',
        message: `Principal N$${args.principal} exceeds product maximum N$${cfg.maxAmount}.`,
      });
    }
    if (cfg.minTermMonths && args.termMonths < cfg.minTermMonths) {
      throw new ConvexError({
        code: 'PRODUCT_VIOLATION',
        message: `Term ${args.termMonths}mo below product minimum ${cfg.minTermMonths}mo.`,
      });
    }
    if (cfg.maxTermMonths && args.termMonths > cfg.maxTermMonths) {
      throw new ConvexError({
        code: 'PRODUCT_VIOLATION',
        message: `Term ${args.termMonths}mo exceeds product maximum ${cfg.maxTermMonths}mo.`,
      });
    }
    if (cfg.maxInterestRate && args.interestRate > cfg.maxInterestRate) {
      throw new ConvexError({
        code: 'PRODUCT_VIOLATION',
        message: `Interest rate ${args.interestRate}% exceeds product max ${cfg.maxInterestRate}%.`,
      });
    }
  }

  return institutionId;
}

/** Insert a draft loan with its loan number, audit log, events and ontology edges. */
async function insertDraftLoan(
  ctx: MutCtx,
  userId: Id<'users'>,
  institutionId: Id<'institutions'> | undefined,
  args: LoanApplicationArgs
): Promise<Id<'loans'>> {
  const now = Date.now();
  // Issued at draft creation rather than at approval because staff and borrowers need
  // something to quote from the first conversation onward, and the loan agreement
  // prints it as "Loan reference".
  const loanNumber = await allocateLoanNumber(ctx, institutionId);
  const loanId = await ctx.db.insert('loans', {
    userId,
    institutionId,
    loanNumber,
    principal: args.principal,
    interestRate: args.interestRate,
    termMonths: args.termMonths,
    monthlyPayment: args.monthlyPayment,
    purpose: args.purpose,
    productVersionId: args.productVersionId,
    monthlyIncome: args.monthlyIncome,
    monthlyExpenses: args.monthlyExpenses,
    existingDebt: args.existingDebt,
    status: 'draft',
    outstandingBalance: args.principal,
    totalPaid: 0,
    createdAt: now,
    updatedAt: now,
  });

  // NOTE: application income is intentionally NOT written back to the
  // profile here. The credit-scoring action already prefers the loan's stored
  // monthlyIncome (processLoanApplication.ts) so DTI is correct regardless,
  // and persisting to the profile would flip FinancialInfoStep to its
  // read-only "income on file" branch for every returning applicant — a UX
  // decision to make deliberately alongside that form, not as a side effect.
  scheduleAuditLog(ctx, 'loan', loanId, 'CREATE', 'none', 'draft');
  emitDomainEvent(
    ctx,
    DOMAIN_EVENTS.LOAN_CREATED,
    'loans',
    loanId,
    { principal: args.principal, interestRate: args.interestRate, termMonths: args.termMonths },
    { actorId: userId, actorType: 'user' }
  );

  // Ontology: user -> borrowed -> loan
  emitRelationship(ctx, { type: 'users', id: userId }, { type: 'loans', id: loanId }, 'borrowed');

  // Ontology: loan -> instance_of -> productVersion (if product-backed)
  if (args.productVersionId) {
    emitRelationship(
      ctx,
      { type: 'loans', id: loanId },
      { type: 'productVersions', id: args.productVersionId },
      'instance_of'
    );
    emitEvent(ctx, {
      eventType: 'loan.product_validated',
      entityType: 'loans',
      entityId: loanId,
      domainSource: 'lending',
      correlationId: generateCorrelationId(),
      actorId: userId,
      actorType: 'user',
      payload: { productVersionId: args.productVersionId },
    });
  }

  return loanId;
}

/** Move a draft to submitted and start credit scoring. Caller checks ownership and KYC. */
async function submitDraftLoan(ctx: MutCtx, loan: Doc<'loans'>): Promise<void> {
  if (loan.status !== 'draft') {
    throw new ConvexError({
      code: 'INVALID_STATE',
      message: `Loan cannot be submitted from status '${loan.status}'.`,
    });
  }

  await ctx.db.patch(loan._id, { status: 'submitted', updatedAt: Date.now() });
  scheduleAuditLog(ctx, 'loan', loan._id, 'SUBMIT', 'draft', 'submitted');
  emitDomainEvent(ctx, DOMAIN_EVENTS.LOAN_SUBMITTED, 'loans', loan._id, {
    principal: loan.principal,
  });

  await ctx.scheduler.runAfter(0, internal.actions.processLoanApplication.processLoanApplication, {
    loanId: loan._id,
    userId: loan.userId,
    amount: loan.principal,
    interestRate: loan.interestRate,
    termMonths: loan.termMonths,
    purpose: loan.purpose,
    monthlyIncome: loan.monthlyIncome,
    monthlyExpenses: loan.monthlyExpenses,
    existingDebt: loan.existingDebt,
  });
}

const sameTerms = (loan: Doc<'loans'>, args: LoanApplicationArgs) =>
  loan.principal === args.principal &&
  loan.termMonths === args.termMonths &&
  loan.interestRate === args.interestRate;

/** How long a just-submitted application absorbs a repeat submit of the same terms. */
const RESUBMIT_WINDOW_MS = 2 * 60_000;

export const createLoan = mutation({
  args: loanApplicationArgs,
  handler: async (ctx, args) => {
    const userId = await assertClient(ctx);
    await assertCallerClientFeatureEnabled(ctx, 'clientApplications');
    // KYC is enforced at submission and beyond (not at draft creation) so applicants
    // can build a draft while verification is in progress. See submitLoan / approveLoanCore.
    const institutionId = await validateLoanTerms(ctx, userId, args);

    // --- IDEMPOTENCY GUARD ---
    // Prevent duplicate loan creation from double-clicks (5-second window). Checked
    // before the loan number is allocated, so a double-click does not burn a reference.
    const recentDuplicate = await ctx.db
      .query('loans')
      .withIndex('by_userId', (q) => q.eq('userId', userId))
      .order('desc')
      .first();
    if (
      recentDuplicate &&
      sameTerms(recentDuplicate, args) &&
      Date.now() - recentDuplicate.createdAt < 5000
    ) {
      return recentDuplicate._id;
    }

    return insertDraftLoan(ctx, userId, institutionId, args);
  },
});

/**
 * Apply for a loan in one step: validate, create and submit atomically.
 *
 * The application screen used to call createLoan and then submitLoan. When the second
 * call failed (for example the KYC check, which runs at submission), the draft was left
 * behind with a loan number spent, the borrower saw a generic error, and retrying
 * created a second draft. Here, any failure rolls the whole application back.
 *
 * Retry-safe: a repeat of an application submitted moments ago returns that loan, and
 * an abandoned draft with the same terms (left by the old two-step flow) is reused
 * rather than duplicated.
 */
export const applyForLoan = mutation({
  args: loanApplicationArgs,
  handler: async (ctx, args) => {
    const userId = await assertClient(ctx);
    await assertCallerClientFeatureEnabled(ctx, 'clientApplications');
    await assertKycVerifiedForUser(ctx, userId, 'submit a loan application');
    const institutionId = await validateLoanTerms(ctx, userId, args);

    const recent = await ctx.db
      .query('loans')
      .withIndex('by_userId', (q) => q.eq('userId', userId))
      .order('desc')
      .take(10);

    const justSubmitted = recent.find(
      (loan) =>
        loan.status === 'submitted' &&
        sameTerms(loan, args) &&
        Date.now() - loan.updatedAt < RESUBMIT_WINDOW_MS
    );
    if (justSubmitted) return justSubmitted._id;

    const abandonedDraft = recent.find((loan) => loan.status === 'draft' && sameTerms(loan, args));
    let loanId: Id<'loans'>;
    if (abandonedDraft) {
      loanId = abandonedDraft._id;
      await ctx.db.patch(loanId, {
        purpose: args.purpose,
        monthlyPayment: args.monthlyPayment,
        productVersionId: args.productVersionId,
        monthlyIncome: args.monthlyIncome,
        monthlyExpenses: args.monthlyExpenses,
        existingDebt: args.existingDebt,
        updatedAt: Date.now(),
      });
    } else {
      loanId = await insertDraftLoan(ctx, userId, institutionId, args);
    }

    const draft = await ctx.db.get(loanId);
    if (!draft) throw new ConvexError({ code: 'NOT_FOUND', message: 'Loan not found.' });
    await submitDraftLoan(ctx, draft);
    return loanId;
  },
});

/** Submit a draft loan application for review. */
export const submitLoan = mutation({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }) => {
    await assertClient(ctx);
    await assertCallerClientFeatureEnabled(ctx, 'clientApplications');
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new ConvexError({ code: 'NOT_FOUND', message: 'Loan not found.' });
    await assertOwner(ctx, loan.userId);
    await assertKycVerifiedForUser(ctx, loan.userId, 'submit a loan application');
    await submitDraftLoan(ctx, loan);
  },
});

/**
 * Staff: transition loan to under_review.
 * Replaces the `move_to_review` RPC.
 */
export const moveToReview = mutation({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }) => {
    await assertStaff(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new ConvexError({ code: 'NOT_FOUND', message: 'Loan not found.' });
    const institutionId = await resolveRecordInstitution(ctx, { loanId });
    if (institutionId) await assertTenantStaff(ctx, institutionId);

    if (loan.status !== 'submitted') {
      throw new ConvexError({
        code: 'INVALID_STATE',
        message: `Loan must be in 'submitted' status to move to review. Current: '${loan.status}'.`,
      });
    }

    await ctx.db.patch(loanId, {
      status: 'under_review',
      currentStage: 'officer_review',
      updatedAt: Date.now(),
    });
    scheduleAuditLog(ctx, 'loan', loanId, 'MOVE_TO_REVIEW', 'submitted', 'under_review');
    emitDomainEvent(ctx, DOMAIN_EVENTS.LOAN_UNDER_REVIEW, 'loans', loanId);

    ctx.scheduler
      .runAfter(0, internal.notifications.createNotification, {
        userId: loan.userId,
        title: 'Application Under Review',
        message:
          "Your loan application is now being reviewed by our team. We'll notify you once a decision is made.",
        category: 'loan' as const,
        priority: 'normal' as const,
        actionUrl: `/loans/${loanId}`,
        actionLabel: 'View Application',
      })
      .catch((err: unknown) => console.error('[notification] moveToReview notify failed:', err));
  },
});

/**
 * Staff: approve a loan.
 * Replaces the `approve_loan` RPC.
 */
export const approveLoan = mutation({
  args: {
    loanId: v.id('loans'),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { loanId, notes }) => {
    const staffId = await assertStaff(ctx);
    const institutionId = await resolveRecordInstitution(ctx, { loanId });
    if (institutionId) await assertTenantStaff(ctx, institutionId);
    // All readiness invariants (KYC, scoring, DTI, recommendation, state) and the
    // canonical transition live in approveLoanCore — shared with processApprovalRequest.
    await approveLoanCore(ctx, { loanId, actorUserId: staffId, source: 'direct', notes });
  },
});

/**
 * Staff: reject a loan.
 * Replaces the `reject_loan` RPC.
 */
export const rejectLoan = mutation({
  args: {
    loanId: v.id('loans'),
    reason: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { loanId, reason, notes }) => {
    const staffId = await assertStaff(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new ConvexError({ code: 'NOT_FOUND', message: 'Loan not found.' });
    const institutionId = await resolveRecordInstitution(ctx, { loanId });
    if (institutionId) await assertTenantStaff(ctx, institutionId);

    const rejectable = ['submitted', 'under_review', 'approved'];
    if (!rejectable.includes(loan.status)) {
      throw new ConvexError({
        code: 'INVALID_STATE',
        message: `Loan cannot be rejected from status '${loan.status}'.`,
      });
    }

    await ctx.db.patch(loanId, {
      status: 'rejected',
      rejectionReason: reason,
      rejectedAt: Date.now(),
      updatedAt: Date.now(),
    });
    await cancelOpenAgreements(ctx, loanId, staffId, `Loan rejected: ${reason}`);

    await ctx.db.insert('loanApprovals', {
      loanId,
      reviewedBy: staffId,
      decision: 'rejected',
      institutionId: loan.institutionId,
      notes: notes ?? reason,
      stage: loan.currentStage ?? 'officer_review',
      createdAt: Date.now(),
    });

    scheduleAuditLog(ctx, 'loan', loanId, 'REJECT', loan.status, 'rejected', reason);
    emitDomainEvent(
      ctx,
      DOMAIN_EVENTS.LOAN_REJECTED,
      'loans',
      loanId,
      { reason },
      { actorId: staffId, actorType: 'user' }
    );
  },
});

/**
 * Mark loan as funded after successful disbursement.
 * INTERNAL — not callable from browser. Called by disbursements.ts via scheduler.
 */
export const markFunded = internalMutation({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new ConvexError({ code: 'NOT_FOUND', message: 'Loan not found.' });

    await ctx.db.patch(loanId, {
      status: 'funded',
      disbursedAt: Date.now(),
      updatedAt: Date.now(),
    });

    scheduleAuditLog(ctx, 'loan', loanId, 'FUND', 'approved', 'funded');
    emitDomainEvent(ctx, DOMAIN_EVENTS.LOAN_FUNDED, 'loans', loanId, { principal: loan.principal });
  },
});

/**
 * Record credit score result after automated scoring.
 * INTERNAL — called from processLoanApplication action via scheduler.
 */
export const recordCreditScore = internalMutation({
  args: {
    loanId: v.id('loans'),
    creditScore: v.number(),
    monthlyPayment: v.number(),
    debtToIncomeRatio: v.number(),
    recommendation: loanRecommendation,
  },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    await ctx.db.patch(args.loanId, {
      creditScore: args.creditScore,
      monthlyPayment: args.monthlyPayment,
      debtToIncomeRatio: args.debtToIncomeRatio,
      recommendation: args.recommendation,
      updatedAt: Date.now(),
    });
    scheduleAuditEntry(ctx, {
      entityType: 'loans',
      entityId: args.loanId,
      action: 'RECORD_CREDIT_SCORE',
      oldState: { creditScore: loan?.creditScore, debtToIncomeRatio: loan?.debtToIncomeRatio },
      newState: {
        creditScore: args.creditScore,
        debtToIncomeRatio: args.debtToIncomeRatio,
        recommendation: args.recommendation,
      },
    });
  },
});

/**
 * Update loan balance after a payment.
 * INTERNAL — not callable from browser. Called by payments.ts inline.
 */
export const updateLoanBalance = internalMutation({
  args: {
    loanId: v.id('loans'),
    paymentAmount: v.number(),
    principalPaid: v.number(),
  },
  handler: async (ctx, { loanId, paymentAmount, principalPaid }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new ConvexError({ code: 'NOT_FOUND', message: 'Loan not found.' });

    const newBalance = Math.max(0, (loan.outstandingBalance ?? loan.principal) - principalPaid);
    const newTotalPaid = (loan.totalPaid ?? 0) + paymentAmount;

    const updates: Record<string, unknown> = {
      outstandingBalance: newBalance,
      totalPaid: newTotalPaid,
      updatedAt: Date.now(),
    };

    // Audit every balance update (ontology event journal coverage)
    scheduleAuditLog(
      ctx,
      'loans',
      loanId,
      'BALANCE_UPDATE',
      String(loan.outstandingBalance ?? loan.principal),
      String(newBalance)
    );

    if (newBalance === 0) {
      updates.status = 'paid_off';
      updates.completedAt = Date.now();
      scheduleAuditLog(ctx, 'loans', loanId, 'PAID_OFF', loan.status, 'paid_off');
      emitDomainEvent(ctx, DOMAIN_EVENTS.LOAN_PAID_OFF, 'loans', loanId, {
        totalPaid: loan.totalPaid,
      });
      ctx.scheduler
        .runAfter(0, internal.notifications.createNotification, {
          userId: loan.userId,
          title: 'Loan Fully Repaid',
          message:
            'Congratulations! Your loan has been completely paid off. Thank you for your timely repayments.',
          category: 'payment' as const,
          priority: 'high' as const,
          actionUrl: `/loans/${loanId}`,
          actionLabel: 'View Loan',
        })
        .catch((err: unknown) => console.error('[notification] paid_off notify failed:', err));
    } else if (loan.status === 'funded') {
      updates.status = 'active';
      ctx.scheduler
        .runAfter(0, internal.notifications.createNotification, {
          userId: loan.userId,
          title: 'Loan Account Active',
          message: 'Your loan account is now active. Your regular monthly repayments have begun.',
          category: 'loan' as const,
          priority: 'normal' as const,
          actionUrl: `/loans/${loanId}`,
          actionLabel: 'View Loan',
        })
        .catch((err: unknown) => console.error('[notification] funded→active notify failed:', err));
    }

    await ctx.db.patch(loanId, updates);
  },
});

/**
 * Batch update loan statuses (admin only).
 * Used by BatchOperations admin panel.
 */
export const batchUpdateLoanStatus = mutation({
  args: {
    loanIds: v.array(v.id('loans')),
    newStatus: loanStatus,
  },
  handler: async (ctx, { loanIds, newStatus }) => {
    await assertAdmin(ctx);
    const now = Date.now();

    // Batch update may only move loans between non-financial workflow states.
    // Any transition that implies approval-readiness or money movement
    // (approved/active/funded/paid_off/written_off) must go through its dedicated,
    // invariant-enforcing mutation (approveLoanCore, disbursement, payment). This
    // prevents the batch panel from bypassing KYC / scoring / DTI / ledger housekeeping.
    const BATCH_ALLOWED = ['draft', 'submitted', 'under_review', 'rejected'];
    if (!BATCH_ALLOWED.includes(newStatus)) {
      throw new ConvexError({
        code: 'VALIDATION_ERROR',
        message: `Status '${newStatus}' cannot be set via batch update; use the dedicated mutation with its readiness/ledger checks.`,
      });
    }

    let updatedCount = 0;

    for (const loanId of loanIds) {
      const loan = await ctx.db.get(loanId);
      if (!loan) continue;
      const institutionId = await resolveRecordInstitution(ctx, { loanId });
      if (institutionId) await assertTenantStaff(ctx, institutionId);

      const oldStatus = loan.status;
      await ctx.db.patch(loanId, { status: newStatus, updatedAt: now });
      scheduleAuditLog(ctx, 'loan', loanId, 'BATCH_UPDATE', oldStatus, newStatus);
      updatedCount++;
    }

    return { updatedCount };
  },
});
