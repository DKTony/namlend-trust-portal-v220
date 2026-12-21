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

const COMPLETE_SIGNUP: Record<string, string> = {
  'First name': 'Ndapewa',
  'Last name': 'Shilongo',
  Email: 'nd@example.com',
  'Phone number': '+264 81 000 0000',
  'ID number': '90010100000',
  Password: 'correct-horse',
  'Confirm password': 'correct-horse',
};

function fillSignup(overrides: Record<string, string> = {}) {
  for (const [label, value] of Object.entries({ ...COMPLETE_SIGNUP, ...overrides })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.submit(screen.getByTestId('signup-submit-button').closest('form')!);
}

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
    fillSignup({ 'Confirm password': 'correct-hose' });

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
    fillSignup({ Password: 'short', 'Confirm password': 'short' });
    const password = screen.getByLabelText('Password');
    await waitFor(() => expect(password).toHaveFocus());
    expect(password).toHaveAccessibleDescription(/at least 8 characters/);
  });

  it('requires name, phone and ID number before creating an account', async () => {
    renderAuth('?mode=signup');
    // Blank and whitespace-only values both count as missing.
    fillSignup({ 'First name': '', 'Last name': '   ', 'Phone number': '', 'ID number': ' ' });

    const firstName = screen.getByLabelText('First name');
    await waitFor(() => expect(firstName).toHaveFocus());
    for (const [label, message] of [
      ['First name', 'Enter your first name.'],
      ['Last name', 'Enter your last name.'],
      ['Phone number', 'Enter your phone number.'],
      ['ID number', 'Enter your ID number.'],
    ]) {
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message);
    }
    expect(signUp).not.toHaveBeenCalled();
  });

  it('sends trimmed registration details once every field is filled', async () => {
    signUp.mockResolvedValue({ error: null });
    renderAuth('?mode=signup');
    fillSignup({
      'First name': ' Ndapewa ',
      'Last name': 'Shilongo ',
      'Phone number': ' +264 81 000 0000',
      'ID number': '90010100000 ',
    });
    await waitFor(() =>
      expect(signUp).toHaveBeenCalledWith('nd@example.com', 'correct-horse', {
        full_name: 'Ndapewa Shilongo',
        phone: '+264 81 000 0000',
        id_number: '90010100000',
      })
    );
  });

  it('asks for the password beside the field before signing in', async () => {
    renderAuth();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nd@example.com' } });
    fireEvent.click(screen.getByTestId('login-button'));
    const password = screen.getByLabelText('Password');
    await waitFor(() => expect(password).toHaveFocus());
    expect(password).toHaveAccessibleDescription('Enter your password.');
    expect(signIn).not.toHaveBeenCalled();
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
