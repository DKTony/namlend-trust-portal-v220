import '@/i18n';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('keeps the tone of the status when the wording is more specific', () => {
    render(<StatusBadge kind="loan" status="approved" label="Agreement ready to sign" />);
    const badge = screen.getByText('Agreement ready to sign');
    expect(badge).toHaveAttribute('data-status', 'approved');
    expect(badge.className).toContain('--status-approved');
  });

  it('shows a declined application in the rejected tone, never the brand green', () => {
    render(<StatusBadge kind="loan" status="rejected" />);
    const badge = screen.getByText('Not approved');
    expect(badge.className).toContain('--status-rejected');
    expect(badge.className).not.toContain('bg-primary');
  });
});
