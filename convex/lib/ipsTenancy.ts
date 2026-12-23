/**
 * Which lender an IPS/IPP record belongs to.
 *
 * Most of these tables carry no `institutionId`, so the lender is found through what the
 * record is about. Like `resolveRecordInstitution`, each returns `null` when nothing
 * identifies a lender; pass a result to `assertTenantStaff`.
 */

import type { GenericMutationCtx, GenericQueryCtx } from 'convex/server';
import type { DataModel, Doc, Id } from '../_generated/dataModel';
import { resolveRecordInstitution } from './tenancy';

type AnyCtx = GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;
type Lender = Promise<Id<'institutions'> | null>;

/**
 * The transaction decides, then the client the record names, then the holder of its alias,
 * then the record's own stamp.
 */
export async function resolveIpsInstitution(
  ctx: AnyCtx,
  record: {
    transactionId?: Id<'ipsTransactions'>;
    userId?: Id<'users'>;
    aliasId?: Id<'ipsAliasDirectory'>;
    institutionId?: Id<'institutions'>;
  }
): Lender {
  const transaction = record.transactionId ? await ctx.db.get(record.transactionId) : null;
  const fromTransaction = transaction && (await resolveRecordInstitution(ctx, transaction));
  if (fromTransaction) return fromTransaction;
  const alias = !record.userId && record.aliasId ? await ctx.db.get(record.aliasId) : null;
  return resolveRecordInstitution(ctx, {
    userId: record.userId ?? alias?.userId,
    institutionId: record.institutionId,
  });
}

/** A dispute about no known transaction belongs to the lender whose staff raised it. */
export async function resolveDisputeInstitution(
  ctx: AnyCtx,
  dispute: Doc<'ippDisputeCases'>
): Lender {
  return (
    (await resolveIpsInstitution(ctx, { transactionId: dispute.originalTxId })) ??
    resolveRecordInstitution(ctx, { userId: dispute.raisedByUserId })
  );
}

/**
 * A listing for an address no client holds belongs to the lender whose staff added it. The
 * fraud rule names no author but records the transaction it flagged; evidence that staff
 * typed in is not trusted for this.
 */
export async function resolveListingInstitution(
  ctx: AnyCtx,
  listing: Doc<'ippHandleListings'>
): Lender {
  const fromClient = await resolveIpsInstitution(ctx, listing);
  if (fromClient) return fromClient;
  if (listing.createdBy) return resolveRecordInstitution(ctx, { userId: listing.createdBy });
  const flagged = ctx.db.normalizeId(
    'ipsTransactions',
    String(listing.evidence?.transactionId ?? '')
  );
  return resolveIpsInstitution(ctx, { transactionId: flagged ?? undefined });
}

/** An alert about a dispute without a transaction follows the dispute. */
export async function resolveAlertInstitution(ctx: AnyCtx, alert: Doc<'ipsAlerts'>): Lender {
  const fromTransaction = await resolveIpsInstitution(ctx, alert);
  if (fromTransaction) return fromTransaction;
  const disputeId = ctx.db.normalizeId(
    'ippDisputeCases',
    String(alert.metadata?.disputeCaseId ?? '')
  );
  const dispute = disputeId && (await ctx.db.get(disputeId));
  return dispute ? resolveDisputeInstitution(ctx, dispute) : null;
}
