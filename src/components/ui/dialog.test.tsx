import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';

function Harness({ onCloseAutoFocus }: { onCloseAutoFocus?: (event: Event) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Make Payment
      </button>
      <button type="button">Elsewhere</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
          <DialogTitle>Make Payment</DialogTitle>
          <DialogDescription>Check the amount before paying.</DialogDescription>
          <input aria-label="Amount" />
        </DialogContent>
      </Dialog>
    </>
  );
}

const openFrom = (name: string) => {
  const opener = screen.getByRole('button', { name });
  opener.focus();
  fireEvent.click(opener);
  return opener;
};

describe('Dialog focus return', () => {
  it('returns focus to the control that opened it when closed with Escape', async () => {
    render(<Harness />);
    const opener = openFrom('Make Payment');
    const dialog = await screen.findByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it('returns focus to the opener when closed with the close button', async () => {
    render(<Harness />);
    const opener = openFrom('Make Payment');
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it('leaves focus to a consumer that handles it', async () => {
    const elsewhere = vi.fn((event: Event) => {
      event.preventDefault();
      screen.getByRole('button', { name: 'Elsewhere' }).focus();
    });
    render(<Harness onCloseAutoFocus={elsewhere} />);
    openFrom('Make Payment');
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(elsewhere).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });
});
