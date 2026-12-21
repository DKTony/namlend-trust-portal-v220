import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import dashboard from '@/i18n/locales/en/dashboard.json';
import {
  STATUS_TONES,
  loanStatusPresentation,
  paymentStatusPresentation,
} from './statusPresentation';

// Mirrors paymentTxStatus and loanStatus in convex/schema.ts.
const PAYMENT_STATUSES = ['pending', 'processing', 'completed', 'failed', 'reversed', 'refunded'];
const LOAN_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'funded',
  'active',
  'paid_off',
  'defaulted',
  'written_off',
];

describe('paymentStatusPresentation', () => {
  it('gives only a completed payment the success tone and tick', () => {
    const completed = paymentStatusPresentation('completed');
    expect(completed).toMatchObject({ label: 'Paid', tone: 'completed' });
    for (const status of PAYMENT_STATUSES.filter((s) => s !== 'completed')) {
      const p = paymentStatusPresentation(status);
      expect(p.tone, status).not.toBe('completed');
      expect(p.icon, status).not.toBe(completed.icon);
    }
  });

  it('separates failed, reversed and pending payments by label, tone and icon', () => {
    const [pending, failed, reversed] = ['pending', 'failed', 'reversed'].map(
      paymentStatusPresentation
    );
    expect(new Set([pending.label, failed.label, reversed.label]).size).toBe(3);
    expect(new Set([pending.tone, failed.tone, reversed.tone]).size).toBe(3);
    expect(new Set([pending.icon, failed.icon, reversed.icon]).size).toBe(3);
  });

  it('never shows a raw machine state', () => {
    for (const status of [...PAYMENT_STATUSES, 'awaiting_bank_reply', '']) {
      const { label } = paymentStatusPresentation(status);
      expect(label, status).toMatch(/^[A-Z][^_]*$/);
    }
    expect(paymentStatusPresentation('awaiting_bank_reply')).toMatchObject({
      label: 'Awaiting bank reply',
      tone: 'neutral',
    });
  });
});

describe('loanStatusPresentation', () => {
  it('uses the borrower-facing loan copy for every loan status', () => {
    for (const status of LOAN_STATUSES) {
      expect(loanStatusPresentation(status).label, status).toBe(
        (dashboard.status as Record<string, string>)[status]
      );
    }
  });

  it('marks arrears as overdue and a closed loan as completed', () => {
    expect(loanStatusPresentation('defaulted').tone).toBe('overdue');
    expect(loanStatusPresentation('paid_off').tone).toBe('completed');
    expect(loanStatusPresentation('rejected').tone).toBe('rejected');
  });
});

describe('status colour pairs', () => {
  const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8');
  const hsl = (name: string) => {
    const m = css.match(new RegExp(`--${name}:\\s*([\\d.]+) ([\\d.]+)% ([\\d.]+)%`));
    if (!m) throw new Error(`missing --${name}`);
    return m.slice(1).map(Number) as [number, number, number];
  };
  const luminance = ([h, s, l]: [number, number, number]) => {
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const f = (n: number) => {
      const k = (n + h / 30) % 12;
      const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
  };

  it.each(STATUS_TONES.filter((t) => t !== 'neutral'))(
    '--status-%s text reaches 4.5:1 on its background',
    (tone) => {
      const [a, b] = [luminance(hsl(`status-${tone}`)), luminance(hsl(`status-${tone}-bg`))];
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  );
});
