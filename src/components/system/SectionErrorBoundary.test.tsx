import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SectionError } from './SectionError';
import { SectionErrorBoundary } from './SectionErrorBoundary';

const captureException = vi.fn();
vi.mock('@/utils/sentry', () => ({
  captureException: (...args: unknown[]) => captureException(...args),
}));

let broken = true;
function Section() {
  if (broken) throw new Error('Query failed for loan 123');
  return <p>Section content</p>;
}

describe('SectionErrorBoundary', () => {
  beforeEach(() => {
    broken = true;
    captureException.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('replaces only its own section, reports the failure and recovers on retry', () => {
    render(
      <>
        <p>Rest of the page</p>
        <SectionErrorBoundary
          name="loans"
          fallback={(retry) => (
            <SectionError title="Your loans couldn't be loaded" onRetry={retry} />
          )}
        >
          <Section />
        </SectionErrorBoundary>
      </>
    );
    expect(screen.getByText('Rest of the page')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent("Your loans couldn't be loaded");
    expect(document.body.textContent).not.toContain('loan 123');
    expect(captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ section: 'loans' })
    );

    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Section content')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
