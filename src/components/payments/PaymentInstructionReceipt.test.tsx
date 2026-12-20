import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { PaymentInstructionReceipt } from './PaymentInstructionReceipt';

vi.mock('convex/react', () => ({ useQuery: () => undefined }));

const result = {
  referenceNumber: 'PAY-2026-000123',
  amount: 1000,
  fee: 25,
  total: 1025,
  method: 'bank_transfer',
} as never;

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}

function renderReceipt() {
  render(<PaymentInstructionReceipt result={result} loanId="loan-1" onDone={() => {}} />);
  return screen.getByRole('button', { name: 'Copy reference' });
}

describe('PaymentInstructionReceipt copy feedback', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  test('announces a successful copy without renaming the button', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    const button = renderReceipt();
    await act(async () => fireEvent.click(button));
    expect(writeText).toHaveBeenCalledWith('PAY-2026-000123');
    expect(screen.getByRole('status')).toHaveTextContent('Reference copied.');
    expect(screen.getByRole('button', { name: 'Copy reference' })).toBe(button);
  });

  test('explains a denied copy and selects the reference for a manual copy', async () => {
    setClipboard(() => Promise.reject(new DOMException('Denied', 'NotAllowedError')));
    const button = renderReceipt();
    await act(async () => fireEvent.click(button));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Could not copy. The reference is selected: copy it with your keyboard or long-press.'
    );
    expect(window.getSelection()?.toString()).toBe('PAY-2026-000123');
  });

  test('treats a missing clipboard API as a failed copy', async () => {
    const button = renderReceipt();
    await act(async () => fireEvent.click(button));
    expect(screen.getByRole('status')).toHaveTextContent(/Could not copy/);
  });
});
