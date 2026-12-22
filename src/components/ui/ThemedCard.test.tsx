import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { ThemedCard } from './ThemedCard';

describe('ThemedCard', () => {
  test('is static by default: no button role, no Tab stop, no pointer cursor', () => {
    render(<ThemedCard data-testid="card">Summary</ThemedCard>);
    const card = screen.getByTestId('card');
    expect(card).not.toHaveAttribute('role');
    expect(card).not.toHaveAttribute('tabindex');
    expect(card.className).not.toMatch(/cursor-pointer|translate-y|shadow-/);
  });

  test('with onClick it is a keyboard-operable button', () => {
    const onClick = vi.fn();
    render(
      <ThemedCard onClick={onClick} aria-label="Open ticket 12">
        Ticket 12
      </ThemedCard>
    );
    const card = screen.getByRole('button', { name: 'Open ticket 12' });
    expect(card).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  test('keeps a role passed by the caller', () => {
    render(
      <ThemedCard role="group" aria-label="Revenue">
        N$1.00
      </ThemedCard>
    );
    expect(screen.getByRole('group', { name: 'Revenue' })).toBeInTheDocument();
  });
});
