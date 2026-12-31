import { describe, expect, it } from 'vitest';
import { applicationReceivedMessage } from './actions/processLoanApplication';
import { SMS_TEMPLATES } from './actions/sendSms';

// Nothing in the system enforces a decision or payout deadline, so no message may promise one.
const TURNAROUND = /\bwithin\b|\d+\s*-?\s*(hours?|hrs?)\b|same day|next business day/i;

describe('messages sent to borrowers', () => {
  it.each(['LOAN_SUBMITTED', 'LOAN_APPROVED'])('%s SMS promises no turnaround time', (code) => {
    const { template, variables } = SMS_TEMPLATES[code];
    expect(template).not.toMatch(TURNAROUND);
    for (const name of variables) expect(template).toContain(`{${name}}`);
  });

  it('the application-received notification promises no turnaround time', () => {
    const message = applicationReceivedMessage(5000);
    expect(message).toMatch(/N\$5,000/);
    expect(message).not.toMatch(TURNAROUND);
  });
});
