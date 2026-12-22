/**
 * No reset provider is configured in convex/auth.ts, so "Forgot password?" must lead to the
 * lender's contact details, not to a form that can only fail.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const resetPassword = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: null,
    signIn: vi.fn(),
    signUp: vi.fn(),
    loading: false,
    resetPassword,
    updatePassword: vi.fn(),
    authReady: true,
    isLoanOfficer: false,
    isPlatformStaff: false,
  }),
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/components/auth/GoogleSignInButton', () => ({
  GoogleSignInButton: () => <button type="button">Continue with Google</button>,
}));

import Auth from './Auth';

describe('password recovery', () => {
  it('offers the lender contact details instead of a reset form that cannot work', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <Auth />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));

    const heading = screen.getByRole('heading', { name: 'Get back into your account' });
    expect(heading).toHaveFocus();
    expect(screen.queryByRole('button', { name: /send reset link/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();

    const email = screen.getByRole('link', { name: /@/ });
    expect(email.getAttribute('href')).toMatch(/^mailto:[^?]+\?subject=Password%20help$/);
    expect(screen.getByRole('link', { name: /\d/ }).getAttribute('href')).toMatch(/^tel:\+?\d+$/);
    expect(screen.getByText(/never ask for your password/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });
});
