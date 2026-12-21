/**
 * Agreement audit records. Each event is written twice, deliberately:
 *  - `stateTransitions` (via scheduleAuditLog): the lifecycle transition and its actor;
 *  - `auditLogs` (via scheduleAuditEntry): the named action, the responsible user, the
 *    outcome and a detail line — loan reference, purpose or document hash.
 * `stateTransitions` has no action column, so without the second write "who printed
 * this agreement" would be unanswerable. Detail lines never contain borrower PII; a
 * correction's before/after values go to `auditLogs` MASKED (see maskProfileValue).
 */

import { GenericMutationCtx } from 'convex/server';
import { DataModel, Id } from '../../_generated/dataModel';
import { scheduleAuditEntry, scheduleAuditLog } from '../audit';
import type { CorrectableProfileField } from './validation';

/** Masked before/after values of the fields a correction changed, keyed by field. */
export interface MaskedChange {
  before: Record<string, string | null>;
  after: Record<string, string | null>;
}

export function auditAgreement(
  ctx: GenericMutationCtx<DataModel>,
  actorId: Id<'users'> | undefined,
  entityType: string,
  entityId: string,
  action: string,
  fromState: string,
  toState: string,
  detail?: string,
  values?: MaskedChange
): void {
  scheduleAuditLog(ctx, entityType, entityId, action, fromState, toState, detail, { actorId });
  scheduleAuditEntry(ctx, {
    entityType,
    entityId,
    action,
    oldState: { status: fromState, ...(values ? { values: values.before } : {}) },
    newState: {
      status: toState,
      ...(detail ? { detail } : {}),
      ...(values ? { values: values.after } : {}),
    },
    userId: actorId,
  });
}

/** Identifiers: masked to a short tail. Everything else free-text keeps only its initial. */
const IDENTIFIER_FIELDS: readonly CorrectableProfileField[] = [
  'idNumber',
  'phone',
  'accountNumber',
  'branchCode',
  'postalCode',
  'employeeNumber',
];

/**
 * A borrower value as it may appear in the audit trail: enough to tell two values apart
 * in an investigation ("the account was set to one ending 5678"), never enough to
 * reconstruct it. Identifiers keep at most their last four characters and never more
 * than half of them; names, addresses and bank names keep their first letter; the account
 * type is one of four public categories and is kept as is. No hashes: account and phone
 * numbers are short enough that an unkeyed hash could be reversed by trying them all.
 * `null` means the field was empty.
 */
export function maskProfileValue(
  field: CorrectableProfileField,
  value: string | null | undefined
): string | null {
  const v = value?.trim();
  if (!v) return null;
  if (field === 'accountType') return v;
  if (IDENTIFIER_FIELDS.includes(field)) {
    const chars = v.replace(/[^A-Za-z0-9]/g, '');
    const keep = Math.min(4, Math.floor(chars.length / 2));
    return `****${keep ? chars.slice(-keep).toUpperCase() : ''}`;
  }
  return `${Array.from(v)[0].toUpperCase()}***`;
}
