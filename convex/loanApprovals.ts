/**
 * Loan approval history queries.
 * Simple read-only access to the loanApprovals table.
 * Writes happen inside loans.ts (approveLoan / rejectLoan).
 */

import { v } from 'convex/values';
import { query } from './_generated/server';
import { assertOwnerOrTenantStaff, assertStaff } from './lib/auth';
import { listForTenant, resolveRecordInstitution } from './lib/tenancy';

export const getLoanApprovals = query({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return [];
    await assertOwnerOrTenantStaff(ctx, loan.userId, loan.institutionId);

    return ctx.db
      .query('loanApprovals')
      .withIndex('by_loanId', (q) => q.eq('loanId', loanId))
      .order('desc')
      .collect();
  },
});

export const adminListApprovalDecisions = query({
  args: {
    decision: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { decision, limit }) => {
    await assertStaff(ctx);
    const all = await listForTenant(
      ctx,
      ctx.db.query('loanApprovals').order('desc'),
      limit ?? 100,
      (approval) => resolveRecordInstitution(ctx, approval)
    );
    if (decision) {
      return all.filter((a) => a.decision === decision);
    }
    return all;
  },
});
