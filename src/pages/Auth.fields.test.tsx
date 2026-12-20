/**
 * Sign-in and registration fields: every control has a programmatic name, client-side
 * validation is reported beside the field (not only in a toast that disappears), and a busy
 * button still says what it is doing.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => mockUseAuth() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/components/auth/GoogleSignInButton', () => ({
  GoogleSignInButton: () => <button type="button">Continue with Google</button>,
}));

import Auth from './Auth';

const signIn = vi.fn();
const signUp = vi.fn();

function renderAuth(search = '') {
  mockUseAuth.mockReturnValue({
    user: null,
    signIn,
    signUp,
    loading: false,
    resetPassword: vi.fn(),
    updatePassword: vi.fn(),
    authReady: true,
    isLoanOfficer: false,
    isPlatformStaff: false,
  });
  return render(
    <MemoryRouter initialEntries={[`/auth${search}`]}>
      <Auth />
    </MemoryRouter>
  );
}

beforeEach(() => {
  signIn.mockReset();
  signUp.mockReset();
});

describe('auth fields', () => {
  it('names every sign-in field', () => {
    renderAuth();
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  });

  it('names every registration field', () => {
    renderAuth('?mode=signup');
    for (const label of [
      'First name',
      'Last name',
      'Email',
      'Phone number',
      'ID number',
      'Password',
      'Confirm password',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it('reports mismatched passwords beside the field and moves focus there', async () => {
    renderAuth('?mode=signup');
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Ndapewa' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Shilongo' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nd@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'correct-hose' },
    });
    fireEvent.submit(screen.getByTestId('signup-submit-button').closest('form')!);

    const confirm = screen.getByLabelText('Confirm password');
    await waitFor(() => expect(confirm).toHaveFocus());
    expect(confirm).toHaveAttribute('aria-invalid', 'true');
    expect(confirm).toHaveAccessibleDescription('Passwords do not match.');
    expect(signUp).not.toHaveBeenCalled();

    // Correcting the value clears the error.
    fireEvent.change(confirm, { target: { value: 'correct-horse' } });
    expect(confirm).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('reports a short password beside the password field', async () => {
    renderAuth('?mode=signup');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nd@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'short' } });
    fireEvent.submit(screen.getByTestId('signup-submit-button').closest('form')!);
    const password = screen.getByLabelText('Password');
    await waitFor(() => expect(password).toHaveFocus());
    expect(password).toHaveAccessibleDescription(/at least 8 characters/);
  });

  it('keeps the button label while signing in', async () => {
    signIn.mockReturnValue(new Promise(() => {}));
    renderAuth();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nd@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse' } });
    fireEvent.click(screen.getByTestId('login-button'));
    const busy = await screen.findByRole('button', { name: 'Signing in…' });
    expect(busy).toBeDisabled();
  });
});
