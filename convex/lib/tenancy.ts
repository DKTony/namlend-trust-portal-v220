/**
 * Tenant context resolution — the data-plane tenancy boundary.
 *
 * Phase 0 (this file) only *resolves* the caller's tenant; it does NOT yet enforce
 * row-level isolation (that is Phase 1, where tenant-scoped data-access helpers will own
 * the `withIndex('by_institutionId', …)` so feature modules cannot write raw cross-tenant
 * queries). Resolution is tolerant of an unbound account during the transition.
 */

import { GenericMutationCtx, GenericQueryCtx } from 'convex/server';
import { ConvexError } from 'convex/values';
import { DataModel, Doc, Id } from '../_generated/dataModel';
import { assertAuthenticated } from './auth';
import { getBooleanRule } from './ruleEvaluator';

type AnyCtx = GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;
type MutCtx = GenericMutationCtx<DataModel>;

export interface TenantContext {
  userId: Id<'users'>;
  role: string | null;
  /** Bound tenant, or null if the account is not yet bound (transition state). */
  institutionId: Id<'institutions'> | null;
}

const COMMERCIAL_TENANT_TYPES = new Set<Doc<'institutions'>['type']>([
  'lender',
  'bank',
  'fintech',
  'mno',
]);

/** Regulators participate in the institution registry, but are not commercial tenants. */
export function isCommercialTenantInstitution(
  institution: Pick<Doc<'institutions'>, 'type'>
): boolean {
  return COMMERCIAL_TENANT_TYPES.has(institution.type);
}

/**
 * Resolve the caller's tenant context from `userRoles`. Never throws on a missing tenant
 * binding (Phase 0) — returns `institutionId: null` so callers can phase in enforcement.
 */
export async function getCallerInstitution(ctx: AnyCtx): Promise<TenantContext> {
  const userId = await assertAuthenticated(ctx);
  const roleDoc = await ctx.db
    .query('userRoles')
    .withIndex('by_userId', (q) => q.eq('userId', userId))
    .first();
  return {
    userId,
    role: (roleDoc?.role as string | undefined) ?? null,
    institutionId: roleDoc?.institutionId ?? null,
  };
}

/**
 * Like `getCallerInstitution` but requires a bound tenant. Use this in Phase 1+ on paths
 * that must be tenant-scoped. In Phase 0 most callers use the tolerant variant above.
 */
export async function requireTenantContext(
  ctx: AnyCtx
): Promise<TenantContext & { institutionId: Id<'institutions'> }> {
  const tenant = await getCallerInstitution(ctx);
  if (!tenant.institutionId) {
    throw new ConvexError({
      code: 'TENANT_CONTEXT_REQUIRED',
      message: 'Your account is not bound to a tenant.',
    });
  }
  return { ...tenant, institutionId: tenant.institutionId };
}

// ---------------------------------------------------------------------------
// Phase 1a — enforcement (flag-gated) + stamp-on-write + scope-on-read
// ---------------------------------------------------------------------------

/**
 * Is row-level tenant isolation switched on? Gated by the `TENANCY_ENFORCEMENT` businessRule
 * (default false). While off, the stamping/scoping helpers below are INERT so production
 * behaves identically — the owner flips this after backfill + verification.
 */
export async function isTenancyEnforced(ctx: AnyCtx): Promise<boolean> {
  return getBooleanRule(ctx, 'TENANCY_ENFORCEMENT', false);
}

/** Returns the single institution id if exactly one tenant exists, else null. */
async function soleInstitution(ctx: AnyCtx): Promise<Id<'institutions'> | null> {
  const commercialInstitutions = (await ctx.db.query('institutions').collect()).filter(
    isCommercialTenantInstitution
  );
  return commercialInstitutions.length === 1 ? commercialInstitutions[0]._id : null;
}

/** Look up a user's bound tenant from their userRoles row. */
async function institutionForUser(
  ctx: AnyCtx,
  userId: Id<'users'>
): Promise<Id<'institutions'> | null> {
  const roleDoc = await ctx.db
    .query('userRoles')
    .withIndex('by_userId', (q) => q.eq('userId', userId))
    .first();
  return roleDoc?.institutionId ?? null;
}

/** The lender a client or staff member belongs to: their role row's, else their profile's. */
async function lenderOfUser(ctx: AnyCtx, userId: Id<'users'>): Promise<Id<'institutions'> | null> {
  const bound = await institutionForUser(ctx, userId);
  if (bound) return bound;
  const profile = await ctx.db
    .query('profiles')
    .withIndex('by_userId', (q) => q.eq('userId', userId))
    .first();
  return profile?.institutionId ?? null;
}

/**
 * The lender that owns an existing record, for object-level staff checks: pass the result
 * to `assertTenantStaff`. The loan decides, because everything that hangs off it moves that
 * loan's money. Records from before `institutionId` was stamped on write fall back to the
 * borrower's tenant (the same order `resolveWriteInstitution` stamps by). A record about a
 * person rather than a loan (a message, a ticket, a consent) goes by that person's lender.
 * The record's own stamp comes last, because it can be wrong: it may have been copied from
 * whoever wrote the record.
 *
 * Returns `null` when nothing identifies the lender. Callers then rely on their role check
 * alone, so staff are not locked out of rows the tenancy backfill has not reached.
 */
export async function resolveRecordInstitution(
  ctx: AnyCtx,
  record: { loanId?: Id<'loans'>; userId?: Id<'users'>; institutionId?: Id<'institutions'> }
): Promise<Id<'institutions'> | null> {
  const loan = record.loanId ? await ctx.db.get(record.loanId) : null;
  if (loan?.institutionId) return loan.institutionId;
  const personId = loan?.userId ?? record.userId;
  const personLender = personId ? await lenderOfUser(ctx, personId) : null;
  return personLender ?? record.institutionId ?? null;
}

/**
 * Resolve the `institutionId` to stamp on a new row.
 * Priority: parent loan → parent mandate → target user's tenant → caller's tenant → sole tenant.
 * Returns `undefined` (leave column null; backfill handles) only when not enforcing and
 * nothing resolves; throws `TENANT_CONTEXT_REQUIRED` when enforcing and unresolved.
 */
export async function resolveWriteInstitution(
  ctx: MutCtx,
  opts: { loanId?: Id<'loans'>; mandateId?: Id<'mandates'>; userId?: Id<'users'> } = {}
): Promise<Id<'institutions'> | undefined> {
  // 1. Parent loan — works for user AND system writes (webhooks/crons have no caller).
  if (opts.loanId) {
    const loan = await ctx.db.get(opts.loanId);
    if (loan?.institutionId) return loan.institutionId;
  }
  // 2. Parent mandate.
  if (opts.mandateId) {
    const mandate = await ctx.db.get(opts.mandateId);
    if (mandate?.institutionId) return mandate.institutionId;
    if (mandate?.loanId) {
      const loan = await ctx.db.get(mandate.loanId);
      if (loan?.institutionId) return loan.institutionId;
    }
  }
  // 3. The target user the row belongs to (e.g. a notification for a borrower).
  if (opts.userId) {
    const inst = await institutionForUser(ctx, opts.userId);
    if (inst) return inst;
  }
  // 4. Caller's bound tenant (best-effort; system writes have no auth).
  try {
    const callerId = await assertAuthenticated(ctx);
    const inst = await institutionForUser(ctx, callerId);
    if (inst) return inst;
  } catch {
    // unauthenticated system context — fall through
  }
  // 5. Sole-tenant transition fallback.
  const sole = await soleInstitution(ctx);
  if (sole) return sole;

  if (await isTenancyEnforced(ctx)) {
    throw new ConvexError({
      code: 'TENANT_CONTEXT_REQUIRED',
      message: 'Cannot resolve a tenant for this write.',
    });
  }
  return undefined;
}

/**
 * The institution to filter reads by, or `null` when enforcement is off (no filtering).
 * Staff list queries pass results through `applyTenantScope` with this value.
 */
export async function tenantReadScope(ctx: AnyCtx): Promise<Id<'institutions'> | null> {
  if (!(await isTenancyEnforced(ctx))) return null;
  const tenant = await getCallerInstitution(ctx);
  return tenant.institutionId;
}

/**
 * Filter a fetched array to a tenant scope. No-op when `scope` is null (enforcement off).
 * Rows with a null `institutionId` (un-backfilled legacy) are treated as belonging to the
 * scope so enforcement never hides not-yet-stamped data from the sole tenant.
 */
export function applyTenantScope<T extends { institutionId?: Id<'institutions'> }>(
  rows: T[],
  scope: Id<'institutions'> | null
): T[] {
  if (!scope) return rows;
  return rows.filter((r) => r.institutionId === undefined || r.institutionId === scope);
}

/**
 * The first `limit` rows the caller may see. Use instead of `.take(limit)` followed by a
 * filter: limiting first lets another lender's rows fill the page and hide the caller's own.
 */
export async function takeVisible<T>(
  rows: AsyncIterable<T>,
  limit: number,
  isVisible: (row: T) => boolean | Promise<boolean>
): Promise<T[]> {
  const visible: T[] = [];
  if (limit <= 0) return visible;
  for await (const row of rows) {
    if (!(await isVisible(row))) continue;
    visible.push(row);
    if (visible.length >= limit) break;
  }
  return visible;
}

type Lender = Id<'institutions'> | null | undefined;
type ListRows<T> = AsyncIterable<T> & { take(n: number): Promise<T[]> };

/**
 * Rows for a staff list: the first `limit` (every row when omitted) belonging to the caller's
 * lender, in the order `rows` gives them. Plain `take`/`collect` until TENANCY_ENFORCEMENT is
 * on, and rows whose lender is unknown stay visible.
 */
export async function listForTenant<T>(
  ctx: AnyCtx,
  rows: ListRows<T> & { collect(): Promise<T[]> },
  limit: number | undefined,
  lenderOf: (row: T) => Lender | Promise<Lender>
): Promise<T[]> {
  const scope = await tenantReadScope(ctx);
  if (!scope) return limit === undefined ? rows.collect() : rows.take(limit);
  return takeVisible(rows, limit ?? Infinity, async (row) => {
    const lender = await lenderOf(row);
    return !lender || lender === scope;
  });
}

/**
 * `listForTenant` for the newest rows of a table with a `by_institutionId` index, without
 * reading through other lenders' rows. `newestOf` gives one lender's rows, newest first; rows
 * with no lender are read the same way and merged in.
 */
export async function listNewestForTenant<T extends { _creationTime: number }>(
  ctx: AnyCtx,
  rows: ListRows<T>,
  limit: number,
  newestOf: (institutionId: Id<'institutions'> | undefined) => ListRows<T>
): Promise<T[]> {
  const scope = await tenantReadScope(ctx);
  if (!scope) return rows.take(limit);
  const [own, unstamped] = await Promise.all([
    newestOf(scope).take(limit),
    newestOf(undefined).take(limit),
  ]);
  return [...own, ...unstamped].sort((a, b) => b._creationTime - a._creationTime).slice(0, limit);
}

/**
 * Defense-in-depth single-row check: throws if enforcement is on and the row belongs to a
 * different tenant. No-op when off or when the row is unstamped legacy data.
 */
export function assertSameTenant(
  scope: Id<'institutions'> | null,
  rowInstitutionId: Id<'institutions'> | undefined
): void {
  if (!scope || rowInstitutionId === undefined) return;
  if (rowInstitutionId !== scope) {
    throw new ConvexError({
      code: 'FORBIDDEN',
      message: 'You do not have access to this resource.',
    });
  }
}
