import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Radix Slider measures its thumb; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

let signedIn = false;
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: signedIn ? { id: 'u1' } : null }) }));

import HeroSection from '@/components/sections/HeroSection';
import LoanCalculator from './LoanCalculator';

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search}</p>;
}

function renderAt(ui: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={ui} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  signedIn = false;
});

describe('landing calculator', () => {
  it('offers the three loan terms as explicit choices', () => {
    renderAt(<LoanCalculator />);
    const term = screen.getByRole('radiogroup', { name: 'Loan term' });
    const options = within(term).getAllByRole('radio');
    expect(
      options.map((o) => o.getAttribute('aria-label') ?? o.closest('label')?.textContent)
    ).toEqual(['1 month', '3 months', '5 months']);
    expect(within(term).getByRole('radio', { name: '3 months' })).toBeChecked();
  });

  it('updates the estimate when a different term is chosen', () => {
    renderAt(<LoanCalculator />);
    const monthly = () => screen.getByTestId('calculator-monthly').textContent;
    const before = monthly();
    fireEvent.click(screen.getByRole('radio', { name: '5 months' }));
    expect(screen.getByRole('radio', { name: '5 months' })).toBeChecked();
    expect(monthly()).not.toBe(before);
    expect(monthly()).toMatch(/^N\$/);
  });

  it('names the amount slider and reads its value in Namibian dollars', () => {
    renderAt(<LoanCalculator />);
    const amount = screen.getByRole('slider', { name: 'Loan amount' });
    expect(amount).toHaveAttribute('aria-valuetext', expect.stringMatching(/^N\$\s?5,000\.00$/));
    expect(amount).toHaveAttribute('aria-valuemin', '1000');
    expect(amount).toHaveAttribute('aria-valuemax', '50000');
  });

  it('sends a signed-out visitor to sign in, then on to the application', () => {
    renderAt(<LoanCalculator />);
    fireEvent.click(screen.getByRole('button', { name: /apply now/i }));
    expect(screen.getByTestId('where')).toHaveTextContent('/auth?next=/loan-application');
  });
});

describe('landing hero', () => {
  it('asks for nothing it does not use', () => {
    renderAt(<HeroSection />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText(/monthly income/i)).not.toBeInTheDocument();
  });

  it('continues to sign in with a return to the application, and straight there when signed in', () => {
    const { unmount } = renderAt(<HeroSection />);
    fireEvent.click(screen.getByRole('button', { name: /continue to application/i }));
    expect(screen.getByTestId('where')).toHaveTextContent('/auth?next=/loan-application');
    unmount();
    signedIn = true;
    renderAt(<HeroSection />);
    fireEvent.click(screen.getByRole('button', { name: /apply now/i }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/loan-application$/);
  });
});
