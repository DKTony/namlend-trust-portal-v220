import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ErrorBoundary from './ErrorBoundary';

const captureException = vi.fn();
vi.mock('@/utils/sentry', () => ({
  captureException: (...args: unknown[]) => captureException(...args),
}));
vi.mock('@/utils/errorHandler', () => ({
  getRecentUserActions: () => [],
  handleComponentError: () => {},
}));

let shouldThrow = true;
function Flaky() {
  const [n] = useState(0);
  if (shouldThrow) throw new Error('Render failed for loan 123 at /secret?x=1');
  return <p>Recovered {n}</p>;
}

describe('ErrorBoundary fallback', () => {
  beforeEach(() => {
    shouldThrow = true;
    captureException.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  test('does not claim the team was notified, and gives a safe reference and contact', () => {
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>
    );
    expect(
      screen.getByRole('heading', { name: 'This page could not be shown' })
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/notified/i);
    const reference = screen.getByTestId('error-reference').textContent ?? '';
    expect(reference).toMatch(/^ERR-[A-Z0-9]{6,}$/);
    // The same reference reaches error reporting, so support can match it.
    expect(captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ reference })
    );
    expect(
      screen.getAllByRole('link').some((a) => a.getAttribute('href')?.startsWith('mailto:'))
    ).toBe(true);
  });

  test('copies only the reference and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>
    );
    const reference = screen.getByTestId('error-reference').textContent;
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy reference' })));
    expect(writeText).toHaveBeenCalledWith(reference);
    expect(screen.getByRole('status')).toHaveTextContent('Reference copied.');
  });

  test('Try again renders the page once it works', () => {
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>
    );
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Recovered 0')).toBeInTheDocument();
  });
});
