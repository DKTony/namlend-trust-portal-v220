/**
 * Where a borrower's loan application stands, and what happens next — derived from
 * `api.loans.getMyApplications`. Pure functions so the dashboard stays declarative and
 * the stage rules are unit-tested.
 */
import type { TimelineStep } from '@/components/workflow/LoanStatusTimeline';
import type { api } from '@/integrations/convex/api';
import { formatDate } from '@/utils/date';
import type { FunctionReturnType } from 'convex/server';

export type TrackedApplication = FunctionReturnType<typeof api.loans.getMyApplications>[number];

/** Translation function for the `dashboard` namespace (or an identity stub in tests). */
type Translate = (key: string, options?: Record<string, unknown>) => string;

export type ApplicationNextStep =
  | { kind: 'submit_draft' }
  | { kind: 'accept_agreement'; href: string }
  | { kind: 'wait'; reason: 'review' | 'agreement_or_payout' | 'payout' }
  | { kind: 'rejected'; reason?: string }
  | { kind: 'funded' };

const FUNDED = new Set(['funded', 'disbursed', 'active']);
const AGREEMENT_DONE = new Set(['accepted', 'archived']);

export const isAgreementAccepted = (app: TrackedApplication) =>
  !!app.agreement && AGREEMENT_DONE.has(app.agreement.status);

export function applicationNextStep(app: TrackedApplication): ApplicationNextStep {
  if (app.status === 'draft') return { kind: 'submit_draft' };
  if (app.status === 'rejected') {
    // Shown inside a sentence, so drop any trailing full stop the reviewer typed.
    return {
      kind: 'rejected',
      reason: app.rejectionReason?.trim().replace(/\.+$/, '') || undefined,
    };
  }
  if (FUNDED.has(app.status)) return { kind: 'funded' };
  if (app.status === 'approved') {
    if (app.agreement?.canAccept) {
      return { kind: 'accept_agreement', href: `/loans/${app.loanId}/agreement` };
    }
    return { kind: 'wait', reason: isAgreementAccepted(app) ? 'payout' : 'agreement_or_payout' };
  }
  return { kind: 'wait', reason: 'review' };
}

/** A step with no recorded date shows none, rather than a placeholder. */
const dateOf = (ms?: number) => (ms === undefined ? undefined : formatDate(ms));

/**
 * Timeline steps: Submitted → Review → Approved → (Agreement) → Funds sent.
 * The agreement step appears only once an agreement has been issued, so lenders that
 * pay out without one never show a step that cannot complete.
 *
 * A step is worded as done ("Agreement signed") only once it is; until then it names what
 * is still to happen ("Sign agreement").
 */
export function buildApplicationTimeline(app: TrackedApplication, t: Translate): TimelineStep[] {
  const rejected = app.status === 'rejected';
  const withAgreement = app.agreement !== null;

  // How many stages are complete.
  let done: number;
  if (app.status === 'draft') done = 0;
  else if (app.status === 'submitted' || app.status === 'under_review' || rejected) done = 1;
  else if (app.status === 'approved') done = withAgreement && isAgreementAccepted(app) ? 4 : 3;
  else done = withAgreement ? 5 : 4; // funded

  const stages: Array<
    Omit<TimelineStep, 'complete' | 'current' | 'label'> & { doneKey: string; pendingKey: string }
  > = [
    {
      status: 'submitted',
      doneKey: 'submitted',
      pendingKey: 'submittedPending',
      date: dateOf(app.submittedAt),
    },
    {
      status: 'under_review',
      doneKey: 'review',
      pendingKey: 'reviewPending',
      date: dateOf(rejected ? app.rejectedAt : app.reviewStartedAt),
      description: rejected
        ? app.rejectionReason || t('applications.stages.notApproved')
        : undefined,
      rejected,
    },
    {
      status: 'approved',
      doneKey: 'approved',
      pendingKey: 'approvedPending',
      date: dateOf(app.approvedAt),
    },
    ...(withAgreement
      ? [
          {
            status: 'agreement',
            doneKey: 'agreement',
            pendingKey: app.agreement?.canAccept ? 'agreementToSign' : 'agreementPending',
            date: dateOf(app.agreement?.acceptedAt),
          },
        ]
      : []),
    {
      status: 'disbursed',
      doneKey: 'funded',
      pendingKey: 'fundedPending',
      date: dateOf(app.disbursedAt),
    },
  ];

  const steps = stages.map(({ doneKey, pendingKey, ...stage }, index) => {
    const complete = index < done || (rejected && index === 1);
    return {
      ...stage,
      label: t(`applications.stages.${complete ? doneKey : pendingKey}`),
      complete,
      current: !rejected && index === done,
    };
  });
  // A declined application ends at review.
  return rejected ? steps.slice(0, 2) : steps;
}

/** Plain-language status for badges. */
export function applicationStatusLabel(app: TrackedApplication, t: Translate): string {
  if (app.status === 'approved' && app.agreement?.canAccept) {
    return t('status.agreementReady');
  }
  return t(`status.${FUNDED.has(app.status) ? 'funded' : app.status}`);
}
