import { ConvexError } from 'convex/values';

/**
 * Extract a user-friendly message from a Convex mutation error.
 * Returns specific messages for known error codes (FORBIDDEN, NOT_FOUND, etc.)
 * and falls back to the provided default message.
 */
export function handleMutationError(error: unknown, fallbackMessage: string): string {
  if (error instanceof ConvexError) {
    const data = error.data as Record<string, unknown> | undefined;
    if (data?.code === 'FORBIDDEN') return 'Admin access required for this action.';
    if (data?.code === 'NOT_FOUND') return String(data.message ?? 'Record not found.');
    if (data?.code === 'VALIDATION') return String(data.message ?? 'Validation error.');
    if (data?.code === 'INVALID_STATE')
      return String(data.message ?? 'Invalid state for this operation.');
    if (data?.message) return String(data.message);
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallbackMessage;
}

/**
 * A message that is safe to show a borrower: the server's own wording for a
 * `ConvexError` (validation, state and policy errors are written for people), and the
 * fallback for anything else. Unlike `handleMutationError` it never shows a raw
 * `Error.message`, which in production is a "[Request ID: …] Server Error" envelope.
 */
export function userFacingError(error: unknown, fallbackMessage: string): string {
  if (error instanceof ConvexError) {
    const message = (error.data as { message?: unknown } | undefined)?.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallbackMessage;
}
