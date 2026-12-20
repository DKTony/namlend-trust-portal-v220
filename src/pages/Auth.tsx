import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { ContactLinks } from '@/components/shared/PolicyContact';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedInput } from '@/components/ui/ThemedInput';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { resolvePostLoginRoute } from '@/lib/routing';
import { DEFAULT_BRANDING } from '@/types/branding';
import { cn } from '@/lib/utils';
import { ArrowRight, FileText, Loader2, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';

// Email validation schema
const emailSchema = z
  .string()
  .email('Please enter a valid email address')
  .min(1, 'Email is required');

type AuthMode = 'login' | 'signup' | 'forgot_password';

export default function Auth() {
  const {
    user,
    signIn,
    signUp,
    loading,
    updatePassword,
    authReady,
    isLoanOfficer,
    isPlatformStaff,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const nextParam = searchParams.get('next');

  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    searchParams.get('mode') === 'signup' ? 'signup' : 'login'
  );
  const [isPasswordReset, setIsPasswordReset] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Client-side validation is shown beside the field it concerns (keyed by input id) rather
  // than in a toast that disappears. `errorFocus` changes only on a failed submit, so
  // correcting one field never pulls focus away while the person is typing.
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorFocus, setErrorFocus] = useState(0);
  const reportErrors = (errors: Record<string, string>) => {
    setFieldErrors(errors);
    setErrorFocus((n) => n + 1);
  };
  const clearFieldError = (e: React.FormEvent<HTMLFormElement>) => {
    const id = (e.target as HTMLElement).id;
    if (fieldErrors[id]) setFieldErrors(({ [id]: _cleared, ...rest }) => rest);
  };
  const errorProps = (id: string) =>
    fieldErrors[id] ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-error` } : {};
  useEffect(() => {
    if (errorFocus === 0) return;
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errorFocus]);

  // Form States
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Signup State
  const [signupData, setSignupData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    idNumber: '',
  });

  // Password Reset State
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Password reset wins over mode=signup/login from the landing CTAs.
  useEffect(() => {
    const resetParam = searchParams.get('reset');
    if (resetParam === 'true') {
      setIsPasswordReset(true);
      return;
    }
    const modeParam = searchParams.get('mode');
    if (modeParam === 'signup') {
      setAuthMode('signup');
    } else if (modeParam === 'login') {
      setAuthMode('login');
    }
  }, [searchParams]);

  const switchAuthMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setFieldErrors({});
    if (mode === 'forgot_password') return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (mode === 'signup') {
          next.set('mode', 'signup');
        } else {
          next.delete('mode');
        }
        return next;
      },
      { replace: true }
    );
  };

  // Wait for both tenant and platform role queries before choosing a console.
  useEffect(() => {
    if (!user || isPasswordReset || !authReady) return;
    navigate(resolvePostLoginRoute(nextParam, { isPlatformStaff, isLoanOfficer }), {
      replace: true,
    });
  }, [user, authReady, isPasswordReset, nextParam, navigate, isPlatformStaff, isLoanOfficer]);

  // A failed OAuth callback (blocked account link, cancelled consent, any server-side
  // error) redirects back here with `oauth=return` but WITHOUT the `?code=` a success
  // carries — the library gives the browser no error signal, so this sentinel is the
  // only way to notice. Success returns also carry `oauth=return`, so wait out the
  // code exchange: only conclude failure once auth has settled and no session emerged.
  const oauthFailureChecked = useRef(false);
  const recoveryHeading = useRef<HTMLHeadingElement>(null);
  // Moving to recovery replaces the form under the pointer; take focus to its heading.
  useEffect(() => {
    if (authMode === 'forgot_password') recoveryHeading.current?.focus();
  }, [authMode]);
  useEffect(() => {
    if (searchParams.get('oauth') !== 'return' || oauthFailureChecked.current) return;
    if (loading) return; // ConvexAuthProvider still exchanging the code
    if (user) {
      oauthFailureChecked.current = true; // success — the redirect effect handles it
      return;
    }
    // Grace period: between the library consuming `?code=` and the session queries
    // resolving there is a brief authenticated-but-user-null window.
    const timer = setTimeout(() => {
      if (oauthFailureChecked.current) return;
      oauthFailureChecked.current = true;
      toast({
        title: 'Google sign-in did not complete',
        description:
          'If this email already has a password account, sign in with your password ' +
          'instead. Otherwise, please try again.',
        variant: 'destructive',
      });
    }, 2500);
    return () => clearTimeout(timer);
  }, [searchParams, loading, user]);

  // Handlers
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // noValidate turns off the browser's `required` check, so both fields are checked here.
      const emailValidation = emailSchema.safeParse(email.trim());
      const errors: Record<string, string> = {};
      if (!emailValidation.success) {
        errors['login-email'] = emailValidation.error.issues[0].message;
      }
      if (!password) errors['login-password'] = 'Enter your password.';
      if (Object.keys(errors).length > 0) {
        reportErrors(errors);
        setIsLoading(false);
        return;
      }

      const normalizedLoginEmail = email.trim().toLowerCase();

      const { error } = await signIn(normalizedLoginEmail, password);
      if (error) {
        toast({
          title: 'Login Failed',
          description: error.message,
          variant: 'destructive',
        });
        setIsLoading(false);
        return;
      }

      // Convex Auth handles session natively. The useEffect redirect (line ~58)
      // will fire once the profile and both role queries populate.
      toast({ title: 'Welcome back!', description: 'You have been successfully logged in.' });
    } catch (error) {
      console.error('Login error:', error);
      toast({
        title: 'Login Error',
        description: 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    // All client-side checks at once, so every problem is visible after one submit.
    // The form sets noValidate so errors render inline, which also turns off the browser's
    // `required` check: every required field must be checked here, or blank profiles get
    // through (the password provider accepts them).
    const firstName = signupData.firstName.trim();
    const lastName = signupData.lastName.trim();
    const phone = signupData.phone.trim();
    const idNumber = signupData.idNumber.trim();
    const emailCheck = emailSchema.safeParse(signupData.email.trim());
    const errors: Record<string, string> = {};
    if (!firstName) errors['signup-first-name'] = 'Enter your first name.';
    if (!lastName) errors['signup-last-name'] = 'Enter your last name.';
    if (!emailCheck.success) errors['signup-email'] = emailCheck.error.issues[0].message;
    if (!phone) errors['signup-phone'] = 'Enter your phone number.';
    if (!idNumber) errors['signup-id-number'] = 'Enter your ID number.';
    // Convex Auth's default password policy requires 8+ characters. Check it here so
    // the user gets a clear message instead of a raw server "Invalid password".
    if (signupData.password.length < 8) {
      errors['signup-password'] = 'Use at least 8 characters.';
    } else if (signupData.password !== signupData.confirmPassword) {
      errors['signup-confirm-password'] = 'Passwords do not match.';
    }
    if (!emailCheck.success || Object.keys(errors).length > 0) {
      reportErrors(errors);
      return;
    }

    setIsLoading(true);
    try {
      const normalizedSignupEmail = emailCheck.data.toLowerCase();
      const { error } = await signUp(normalizedSignupEmail, signupData.password, {
        full_name: `${firstName} ${lastName}`,
        phone,
        id_number: idNumber,
      });

      if (error) {
        toast({ title: 'Registration Failed', description: error.message, variant: 'destructive' });
      } else {
        // Profile + role are created by enrollUser, invoked from the
        // createOrUpdateUser callback in convex/auth.ts.
        // The useEffect redirect will fire once auth state settles.
        toast({ title: 'Account Created', description: 'Welcome! Your account has been created.' });
      }
    } catch (error) {
      toast({
        title: 'Registration Error',
        description: 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      reportErrors({ 'reset-new-password': 'Use at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      reportErrors({ 'reset-confirm-password': 'Passwords do not match.' });
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await updatePassword(newPassword);
      if (error) {
        toast({ title: 'Update Failed', description: error.message, variant: 'destructive' });
      } else {
        toast({ title: 'Success', description: 'Password updated. Please sign in.' });
        setIsPasswordReset(false);
        switchAuthMode('login');
        // Clearing reset mode releases the role-aware redirect effect above.
      }
    } catch (error) {
      toast({
        title: 'Update Error',
        description: 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (loading) {
    return (
      <div className={cn('min-h-screen flex items-center justify-center', 'bg-background')}>
        <Loader2
          className={cn('h-8 w-8 motion-safe:animate-spin', 'font-sans text-foreground')}
          aria-label="Loading"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'min-h-screen flex items-center justify-center p-4 font-sans motion-safe:transition-colors motion-safe:duration-500',
        'bg-background'
      )}
    >
      <div
        className={cn(
          'max-w-5xl w-full overflow-hidden flex md:min-h-[650px]',
          'rounded-2xl border border-border bg-white shadow-[0_12px_32px_rgba(39,79,53,0.06)]',
          'rounded-2xl'
        )}
      >
        {/* Left Side: Brand & Visual */}
        <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-primary-hover p-12 text-white md:flex">
          {/* Abstract Background Elements */}
          <div className="pointer-events-none absolute -mr-20 -mt-20 h-96 w-96 rounded-full bg-[var(--brand-secondary)] opacity-25 blur-[120px] right-0 top-0" />
          <div className="pointer-events-none absolute -mb-10 -ml-10 h-80 w-80 rounded-full bg-primary opacity-35 blur-[100px] bottom-0 left-0" />

          <div className="relative z-10">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-3 mb-2 text-left"
              data-testid="auth-brand-home"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-background p-1 shadow-glow">
                <img
                  src="/og-financial-mark-v2.svg"
                  alt=""
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="text-xl font-bold tracking-tight text-white">
                OG Financial Services
              </span>
            </button>
          </div>

          <div className="relative z-10 max-w-md">
            <h2 className="text-5xl font-extrabold tracking-tight mb-6 leading-tight text-white">
              Financial freedom <br /> <span className="text-white/70">starts here.</span>
            </h2>
            <p className="text-lg leading-relaxed text-white/70">
              Apply for fair, regulated loans with verified KYC and a responsible credit review.
              Designed for the modern Namibian economy.
            </p>
          </div>

          <div className="relative z-10 flex w-fit items-center gap-3 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-white/80 backdrop-blur-sm">
            <ShieldCheck size={18} className="text-accent" aria-hidden />
            <span>Identity verified and credit reviewed before any loan</span>
          </div>
        </div>

        {/* Right Side: Form */}
        <div
          className={cn(
            'relative flex w-full flex-col justify-center bg-white p-5 sm:p-8 md:w-1/2 lg:p-12'
          )}
        >
          <div className="max-w-md mx-auto w-full">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="mb-6 text-sm font-medium text-foreground hover:underline"
              data-testid="auth-back-home"
            >
              Back to home
            </button>
            {/* Header Section */}
            <div className="mb-8">
              {isPasswordReset ? (
                <>
                  <h3 className={cn('text-2xl font-bold mb-2', 'font-sans text-foreground')}>
                    Reset Password
                  </h3>
                  <p className="text-muted-foreground">Create a new secure password.</p>
                </>
              ) : authMode === 'login' ? (
                <>
                  <h3 className={cn('text-2xl font-bold mb-2', 'font-sans text-foreground')}>
                    Welcome back
                  </h3>
                  <p className="text-muted-foreground">Please enter your details to sign in.</p>
                </>
              ) : authMode === 'signup' ? (
                <>
                  <h3 className={cn('text-2xl font-bold mb-2', 'font-sans text-foreground')}>
                    Create Account
                  </h3>
                  <p className="text-muted-foreground">
                    Apply with OG Financial Services for responsible credit review.
                  </p>
                </>
              ) : (
                <>
                  <h3
                    ref={recoveryHeading}
                    tabIndex={-1}
                    className={cn(
                      'text-2xl font-bold mb-2 focus:outline-none',
                      'font-sans text-foreground'
                    )}
                  >
                    Get back into your account
                  </h3>
                  <p className="text-muted-foreground">
                    Online password reset is not available yet.
                  </p>
                </>
              )}
            </div>

            {/* Forms */}
            {isPasswordReset ? (
              // PASSWORD RESET FORM
              <form
                onSubmit={handlePasswordReset}
                className="space-y-5"
                onChange={clearFieldError}
                noValidate
              >
                <div className="space-y-2">
                  <label
                    htmlFor="reset-new-password"
                    className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                  >
                    New password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-3 text-muted-foreground z-10" size={20} />
                    <ThemedInput
                      id="reset-new-password"
                      {...errorProps('reset-new-password')}
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="pl-12"
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  <FieldError id="reset-new-password" errors={fieldErrors} />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="reset-confirm-password"
                    className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-3 text-muted-foreground z-10" size={20} />
                    <ThemedInput
                      id="reset-confirm-password"
                      {...errorProps('reset-confirm-password')}
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="pl-12"
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  <FieldError id="reset-confirm-password" errors={fieldErrors} />
                </div>

                <ThemedButton type="submit" disabled={isLoading} className="w-full mt-4">
                  {isLoading ? <Busy text="Updating password…" /> : 'Update password'}
                </ThemedButton>
              </form>
            ) : authMode === 'login' ? (
              // LOGIN FORM
              <>
                <GoogleSignInButton next={nextParam} className="mb-5" />
                <form
                  onSubmit={handleLogin}
                  onChange={clearFieldError}
                  noValidate
                  className="space-y-5"
                  data-e2e-convex-url={import.meta.env.VITE_CONVEX_URL ?? ''}
                >
                  <div className="space-y-2">
                    <label
                      htmlFor="login-email"
                      className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                    >
                      Email
                    </label>
                    <div className="relative">
                      <Mail
                        className="absolute left-4 top-3 text-muted-foreground z-10"
                        size={20}
                      />
                      <ThemedInput
                        id="login-email"
                        {...errorProps('login-email')}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-12"
                        placeholder="name@example.com"
                        required
                        data-testid="email-input"
                      />
                    </div>
                    <FieldError id="login-email" errors={fieldErrors} />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label
                        htmlFor="login-password"
                        className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchAuthMode('forgot_password')}
                        className="text-xs text-primary hover:text-primary/80 font-medium"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock
                        className="absolute left-4 top-3 text-muted-foreground z-10"
                        size={20}
                      />
                      <ThemedInput
                        id="login-password"
                        {...errorProps('login-password')}
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pl-12"
                        placeholder="••••••••"
                        required
                        data-testid="password-input"
                      />
                    </div>
                    <FieldError id="login-password" errors={fieldErrors} />
                  </div>

                  <ThemedButton
                    type="submit"
                    disabled={isLoading}
                    className="w-full mt-4"
                    data-testid="login-button"
                  >
                    {isLoading ? (
                      <Busy text="Signing in…" />
                    ) : (
                      <>
                        Sign In <ArrowRight size={20} aria-hidden />
                      </>
                    )}
                  </ThemedButton>
                </form>
              </>
            ) : authMode === 'signup' ? (
              // SIGNUP FORM
              <>
                <GoogleSignInButton next={nextParam} className="mb-4" />
                <form
                  onSubmit={handleSignup}
                  className="space-y-4"
                  onChange={clearFieldError}
                  noValidate
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label
                        htmlFor="signup-first-name"
                        className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                      >
                        First name
                      </label>
                      <div className="relative">
                        <User
                          className="absolute left-4 top-3 text-muted-foreground z-10"
                          size={18}
                        />
                        <ThemedInput
                          id="signup-first-name"
                          {...errorProps('signup-first-name')}
                          value={signupData.firstName}
                          onChange={(e) =>
                            setSignupData({ ...signupData, firstName: e.target.value })
                          }
                          className="pl-10"
                          placeholder="John"
                          required
                          data-testid="signup-first-name-input"
                        />
                      </div>
                      <FieldError id="signup-first-name" errors={fieldErrors} />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="signup-last-name"
                        className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                      >
                        Last name
                      </label>
                      <div className="relative">
                        <User
                          className="absolute left-4 top-3 text-muted-foreground z-10"
                          size={18}
                        />
                        <ThemedInput
                          id="signup-last-name"
                          {...errorProps('signup-last-name')}
                          value={signupData.lastName}
                          onChange={(e) =>
                            setSignupData({ ...signupData, lastName: e.target.value })
                          }
                          className="pl-10"
                          placeholder="Doe"
                          required
                          data-testid="signup-last-name-input"
                        />
                      </div>
                      <FieldError id="signup-last-name" errors={fieldErrors} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="signup-email"
                      className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                    >
                      Email
                    </label>
                    <div className="relative">
                      <Mail
                        className="absolute left-4 top-3 text-muted-foreground z-10"
                        size={18}
                      />
                      <ThemedInput
                        id="signup-email"
                        {...errorProps('signup-email')}
                        type="email"
                        value={signupData.email}
                        onChange={(e) => setSignupData({ ...signupData, email: e.target.value })}
                        className="pl-10"
                        placeholder="name@example.com"
                        required
                        data-testid="signup-email-input"
                      />
                    </div>
                    <FieldError id="signup-email" errors={fieldErrors} />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label
                        htmlFor="signup-phone"
                        className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                      >
                        Phone number
                      </label>
                      <div className="relative">
                        <Phone
                          className="absolute left-4 top-3 text-muted-foreground z-10"
                          size={18}
                        />
                        <ThemedInput
                          id="signup-phone"
                          {...errorProps('signup-phone')}
                          value={signupData.phone}
                          onChange={(e) => setSignupData({ ...signupData, phone: e.target.value })}
                          className="pl-10"
                          placeholder="+264 81..."
                          required
                          data-testid="signup-phone-input"
                        />
                      </div>
                      <FieldError id="signup-phone" errors={fieldErrors} />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="signup-id-number"
                        className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                      >
                        ID number
                      </label>
                      <div className="relative">
                        <FileText
                          className="absolute left-4 top-3 text-muted-foreground z-10"
                          size={18}
                        />
                        <ThemedInput
                          id="signup-id-number"
                          {...errorProps('signup-id-number')}
                          value={signupData.idNumber}
                          onChange={(e) =>
                            setSignupData({ ...signupData, idNumber: e.target.value })
                          }
                          className="pl-10"
                          placeholder="ID Number"
                          required
                          data-testid="signup-id-number-input"
                        />
                      </div>
                      <FieldError id="signup-id-number" errors={fieldErrors} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="signup-password"
                      className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="absolute left-4 top-3 text-muted-foreground z-10"
                        size={18}
                      />
                      <ThemedInput
                        id="signup-password"
                        {...errorProps('signup-password')}
                        type="password"
                        value={signupData.password}
                        onChange={(e) => setSignupData({ ...signupData, password: e.target.value })}
                        className="pl-10"
                        placeholder="Create password"
                        required
                        data-testid="signup-password-input"
                      />
                    </div>
                    <FieldError id="signup-password" errors={fieldErrors} />
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="signup-confirm-password"
                      className={cn('text-sm font-semibold', 'font-sans text-foreground')}
                    >
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock
                        className="absolute left-4 top-3 text-muted-foreground z-10"
                        size={18}
                      />
                      <ThemedInput
                        id="signup-confirm-password"
                        {...errorProps('signup-confirm-password')}
                        type="password"
                        value={signupData.confirmPassword}
                        onChange={(e) =>
                          setSignupData({ ...signupData, confirmPassword: e.target.value })
                        }
                        className="pl-10"
                        placeholder="Confirm password"
                        required
                        data-testid="signup-confirm-password-input"
                      />
                    </div>
                    <FieldError id="signup-confirm-password" errors={fieldErrors} />
                  </div>

                  <ThemedButton
                    type="submit"
                    disabled={isLoading}
                    className="w-full mt-4"
                    data-testid="signup-submit-button"
                  >
                    {isLoading ? (
                      <Busy text="Creating account…" />
                    ) : (
                      <>
                        Create Account <ArrowRight size={20} aria-hidden />
                      </>
                    )}
                  </ThemedButton>
                </form>
              </>
            ) : (
              // Password recovery: no reset provider is configured, so the lender's desk restores access.
              <div className="space-y-5 text-sm leading-relaxed" data-testid="password-recovery">
                <p className="text-foreground">
                  Contact {DEFAULT_BRANDING.general.company_name}. After confirming who you are, the
                  team will help you sign in again.
                </p>
                <ContactLinks contact={DEFAULT_BRANDING.general} subject="Password help" />
                <p className="text-muted-foreground">
                  We will never ask for your password. Do not send it, or your ID number, by email.
                </p>
                <ThemedButton
                  type="button"
                  variant="outline"
                  onClick={() => switchAuthMode('login')}
                  className="w-full"
                >
                  Back to sign in
                </ThemedButton>
              </div>
            )}

            {/* Footer Links */}
            {!isPasswordReset && authMode !== 'forgot_password' && (
              <div className="mt-8 text-center">
                {authMode === 'login' ? (
                  <p className="text-sm text-muted-foreground">
                    Don't have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchAuthMode('signup')}
                      className="text-foreground font-semibold hover:underline"
                      data-testid="auth-switch-to-signup"
                    >
                      Create one
                    </button>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchAuthMode('login')}
                      className="text-foreground font-semibold hover:underline"
                      data-testid="auth-switch-to-login"
                    >
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <>
      <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden />
      {text}
    </>
  );
}

function FieldError({ id, errors }: { id: string; errors: Record<string, string> }) {
  if (!errors[id]) return null;
  return (
    <p id={`${id}-error`} className="text-sm text-destructive">
      {errors[id]}
    </p>
  );
}
