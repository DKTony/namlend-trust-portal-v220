import dashboard from '@/i18n/locales/en/dashboard.json';
import { describe, expect, it } from 'vitest';
import {
  applicationNextStep,
  applicationStatusLabel,
  buildApplicationTimeline,
  type TrackedApplication,
} from './applicationProgress';

const t = (key: string) => key;

function app(overrides: Partial<TrackedApplication> = {}): TrackedApplication {
  return {
    loanId: 'loan123' as TrackedApplication['loanId'],
    principal: 5000,
    termMonths: 12,
    status: 'under_review',
    createdAt: 0,
    submittedAt: Date.UTC(2026, 10, 1),
    agreement: null,
    ...overrides,
  } as TrackedApplication;
}

const shape = (steps: ReturnType<typeof buildApplicationTimeline>) =>
  steps.map(
    (s) => `${s.status}:${s.rejected ? 'x' : s.complete ? 'done' : s.current ? 'now' : '-'}`
  );

describe('applicationNextStep', () => {
  it('asks for submission of a draft', () => {
    expect(applicationNextStep(app({ status: 'draft' }))).toEqual({ kind: 'submit_draft' });
  });

  it('waits while the application is in review', () => {
    expect(applicationNextStep(app({ status: 'submitted' }))).toEqual({
      kind: 'wait',
      reason: 'review',
    });
  });

  it('links to the agreement once it can be accepted', () => {
    const next = applicationNextStep(
      app({
        status: 'approved',
        agreement: { status: 'sent', canAccept: true, acceptedAt: undefined },
      })
    );
    expect(next).toEqual({ kind: 'accept_agreement', href: '/loans/loan123/agreement' });
  });

  it('waits for payout after acceptance, or for the agreement when none is issued', () => {
    expect(
      applicationNextStep(
        app({
          status: 'approved',
          agreement: { status: 'archived', canAccept: false, acceptedAt: undefined },
        })
      )
    ).toEqual({ kind: 'wait', reason: 'payout' });
    expect(applicationNextStep(app({ status: 'approved' }))).toEqual({
      kind: 'wait',
      reason: 'agreement_or_payout',
    });
  });

  it('passes on the rejection reason', () => {
    expect(
      applicationNextStep(app({ status: 'rejected', rejectionReason: 'Affordability' }))
    ).toEqual({ kind: 'rejected', reason: 'Affordability' });
    expect(
      applicationNextStep(app({ status: 'rejected', rejectionReason: ' Affordability. ' }))
    ).toEqual({ kind: 'rejected', reason: 'Affordability' });
  });
});

describe('buildApplicationTimeline', () => {
  it('marks review as the current stage after submission, with real dates', () => {
    const steps = buildApplicationTimeline(app(), t);
    expect(shape(steps)).toEqual([
      'submitted:done',
      'under_review:now',
      'approved:-',
      'disbursed:-',
    ]);
    expect(steps[0].date).toMatch(/2026/);
    expect(steps[1].date).toBeUndefined();
  });

  it('adds the agreement step only once one is issued', () => {
    const issued = buildApplicationTimeline(
      app({
        status: 'approved',
        agreement: { status: 'sent', canAccept: true, acceptedAt: undefined },
      }),
      t
    );
    expect(shape(issued)).toEqual([
      'submitted:done',
      'under_review:done',
      'approved:done',
      'agreement:now',
      'disbursed:-',
    ]);

    const accepted = buildApplicationTimeline(
      app({
        status: 'approved',
        agreement: { status: 'accepted', canAccept: false, acceptedAt: 1 },
      }),
      t
    );
    expect(shape(accepted).slice(3)).toEqual(['agreement:done', 'disbursed:now']);
  });

  it('completes every stage once funded', () => {
    const steps = buildApplicationTimeline(app({ status: 'funded', disbursedAt: 1 }), t);
    expect(steps.every((s) => s.complete && !s.current)).toBe(true);
  });

  it('ends a rejected application at review with the reason', () => {
    const steps = buildApplicationTimeline(
      app({ status: 'rejected', rejectionReason: 'Affordability below policy' }),
      t
    );
    expect(shape(steps)).toEqual(['submitted:done', 'under_review:x']);
    expect(steps[1].description).toBe('Affordability below policy');
  });

  it('has nothing complete for a draft', () => {
    const steps = buildApplicationTimeline(app({ status: 'draft', submittedAt: undefined }), t);
    expect(shape(steps)[0]).toBe('submitted:now');
    expect(steps.some((s) => s.complete)).toBe(false);
  });
});

describe('tracker wording', () => {
  const labels = dashboard.applications.stages as Record<string, string>;
  const english = (key: string) => labels[key.replace('applications.stages.', '')] ?? key;
  const agreement = (status: string, canAccept: boolean) =>
    ({ status, canAccept, acceptedAt: undefined }) as TrackedApplication['agreement'];
  const read = (overrides: Partial<TrackedApplication>) =>
    buildApplicationTimeline(app(overrides), english);

  // "Agreement signed · In Progress" told borrowers they had signed when they had not.
  it.each([
    ['draft', app({ status: 'draft' })],
    ['in review', app({ status: 'under_review' })],
    ['agreement waiting', app({ status: 'approved', agreement: agreement('sent', true) })],
    ['payout waiting', app({ status: 'approved', agreement: agreement('accepted', false) })],
  ])('never words an unfinished step as done: %s', (_name, application) => {
    const unfinished = buildApplicationTimeline(application, english).filter((s) => !s.complete);
    expect(unfinished.length).toBeGreaterThan(0);
    for (const step of unfinished) {
      expect(step.label).not.toMatch(/submitted|approved|signed|sent/i);
    }
  });

  it('asks the borrower to sign, then says the agreement is signed', () => {
    const label = (steps: ReturnType<typeof read>) =>
      steps.find((s) => s.status === 'agreement')?.label;
    expect(label(read({ status: 'approved', agreement: agreement('sent', true) }))).toBe(
      'Sign agreement'
    );
    expect(label(read({ status: 'approved', agreement: agreement('accepted', false) }))).toBe(
      'Agreement signed'
    );
  });

  it('words every finished step as done once the loan is funded', () => {
    const steps = read({ status: 'funded', agreement: agreement('accepted', false) });
    expect(steps.map((s) => s.label)).toEqual([
      'Submitted',
      'Reviewed',
      'Approved',
      'Agreement signed',
      'Funds sent',
    ]);
  });
});

describe('applicationStatusLabel', () => {
  it('uses plain-language keys and calls out a waiting agreement', () => {
    expect(applicationStatusLabel(app({ status: 'under_review' }), t)).toBe('status.under_review');
    expect(applicationStatusLabel(app({ status: 'active' }), t)).toBe('status.funded');
    expect(
      applicationStatusLabel(
        app({
          status: 'approved',
          agreement: { status: 'viewed', canAccept: true, acceptedAt: undefined },
        }),
        t
      )
    ).toBe('status.agreementReady');
  });
});
