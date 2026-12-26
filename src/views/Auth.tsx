import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import heroHunterImg from '../assets/images/stryven_hero_hunter.webp';
import { toast } from '../components/ui/Toast';
import { Dialog } from '../components/ui/Dialog';
import { getPasswordStrength, getSignupPasswordRequirements, isValidSignupPassword, SIGNUP_PASSWORD_MIN_LENGTH } from '../lib/passwordPolicy';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Shield,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';

type Mode = 'login' | 'signup';

interface AuthProps {
  initialMode?: Mode;
  onBackToLanding?: () => void;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function Auth({ initialMode = 'login', onBackToLanding }: AuthProps) {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true));

  useEffect(() => {
    setMode(initialMode);
    setFormError(null);
  }, [initialMode]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const cloudReady = isSupabaseConfigured();
  const offlineBlocked = cloudReady && !isOnline;
  const strength = getPasswordStrength(password);
  const passwordRequirements = getSignupPasswordRequirements(password);
  const minPasswordLength = mode === 'signup' ? SIGNUP_PASSWORD_MIN_LENGTH : 6;
  const signupPasswordValid = mode === 'login' || isValidSignupPassword(password);
  const emailValid = email === '' || isValidEmail(email);
  const passwordValid = password === '' || (mode === 'signup' ? isValidSignupPassword(password) : password.length >= minPasswordLength);
  const passwordsMatch = mode === 'login' || password === confirmPassword;
  const usernameValid = mode === 'login' || username.trim().length >= 3;
  const canSubmit =
    !offlineBlocked &&
    isValidEmail(email) &&
    password.length >= minPasswordLength &&
    signupPasswordValid &&
    passwordsMatch &&
    usernameValid &&
    !loading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setLoading(true);
    try {
      setFormError(null);
      if (mode === 'login') {
        const { error } = await signIn(email.trim(), password, remember);
        if (error) {
          setFormError(error);
          toast({ title: 'Login failed', message: error, type: 'error' });
        }
      } else {
        const requested = username.trim().replace(/\s+/g, ' ').slice(0, 20);
        const { error, needsEmailConfirmation, assignedUsername } = await signUp(email.trim(), password, requested);
        if (error) {
          setFormError(error);
          toast({ title: 'Sign up failed', message: error, type: 'error' });
        } else if (needsEmailConfirmation) {
          toast({
            title: 'Confirm your email',
            message: 'Your account was created. Check your inbox to confirm your email before signing in.',
            type: 'success',
          });
        } else if (assignedUsername && assignedUsername !== requested) {
          toast({
            title: 'Welcome to STRYVEN',
            message: `That codename was taken. Assigned codename: ${assignedUsername}`,
            type: 'info',
          });
        } else {
          toast({ title: 'Welcome to STRYVEN', message: 'Account created successfully.', type: 'success' });
        }
      }
    } catch (error) {
      toast({
        title: mode === 'login' ? 'Login failed' : 'Sign up failed',
        message: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(forgotEmail) || forgotSending) return;
    if (!cloudReady) {
      toast({
        title: 'Offline mode active',
        message: 'Password reset emails require Supabase cloud configuration.',
        type: 'info',
      });
      return;
    }
    setForgotSending(true);
    try {
      const redirectTo = `${window.location.origin}/?view=auth&reset=1`;
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), { redirectTo });
      if (error) toast({ title: 'Reset failed', message: error.message, type: 'error' });
      else {
        setForgotSent(true);
        toast({ title: 'Reset link sent', message: 'Check your email for a reset link.', type: 'success' });
      }
    } finally {
      setForgotSending(false);
    }
  };

  return (
    <div className="stryven-auth relative z-10 min-h-[100dvh] grid grid-cols-1 lg:grid-cols-12 bg-canvas text-ink-100">
      {/* Left Column: Full-Viewport Atmospheric Obsidian Monolith */}
      <aside className="stryven-auth-visual lg:col-span-6 relative min-h-0 lg:min-h-[100dvh] flex flex-col justify-between p-4 sm:p-8 lg:p-14 bg-ink-950 border-b lg:border-b-0 lg:border-e border-white/[0.1] overflow-hidden">
        <img
          src={heroHunterImg}
          alt=""
          aria-hidden="true"
          width={1200}
          height={670}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_20%] opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_24%_22%,rgba(117,69,217,0.22),transparent_62%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/76 to-ink-950/58"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-accent-400/40 bg-accent-500/14 text-accent-400">
              <Shield size={18} />
            </span>
            <span className="font-display text-lg font-bold tracking-[0.2em] text-ink-100">STRYVEN</span>
          </div>

          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[4px] text-xs font-semibold text-ink-300 hover:bg-white/[0.06] hover:text-ink-100 transition"
            >
              <ArrowLeft size={15} className="rtl:rotate-180" />
              <span>Overview</span>
            </button>
          )}
        </div>

        <div className="relative z-10 space-y-2 sm:space-y-4 lg:space-y-6 my-auto pt-3 pb-1 lg:py-8 max-w-lg">
          <span className="eyebrow-label text-accent-sec-400 block">Obsidian Access Gateway</span>
          <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink-100 leading-[1.08]">
            Enter the command system for daily discipline.
          </h1>
          <p className="hidden lg:block text-base text-ink-300 leading-relaxed">
            Execute daily quests, train across a 6-day split, log deep Study sessions, and rise across twenty Hunter Ranks.
          </p>

          <ul className="hidden lg:block space-y-3 text-sm text-ink-300 pt-5 border-t border-white/[0.1]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 size={16} className="text-accent-sec-400 shrink-0 mt-0.5" />
              <span>All 8 modules—including THE RULES, Study &amp; 6-Day Training—ready on sign-in</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 size={16} className="text-accent-sec-400 shrink-0 mt-0.5" />
              <span>Deterministic daily XP caps and calendar streak continuity</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 size={16} className="text-accent-sec-400 shrink-0 mt-0.5" />
              <span>Direct email &amp; password security with recovery support</span>
            </li>
          </ul>
        </div>

        <div className="hidden lg:flex relative z-10 pt-4 border-t border-white/[0.1] items-center justify-between text-xs font-mono text-ink-400">
          <span>E-Rank</span>
          <span className="h-[1px] flex-1 mx-4 bg-white/[0.15]" aria-hidden="true" />
          <span className="text-accent-400">System Overlord</span>
        </div>
      </aside>

      {/* Right Column: Clean Email/Password Authentication Console */}
      <div className="stryven-auth-form lg:col-span-6 flex items-start lg:items-center justify-center p-4 sm:p-8 lg:p-14">
        <div className="sv-monolith w-full max-w-md p-5 sm:p-8 space-y-4 sm:space-y-6">
          <div className="space-y-1.5">
            <span className="eyebrow-label text-accent-400">
              {mode === 'login' ? 'Operator Sign In' : 'New Hunter Registration'}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink-100">
              {mode === 'login' ? 'Access your account' : 'Create your hunter account'}
            </h2>
          </div>

          {!cloudReady && (
            <div className="flex items-start gap-2.5 rounded-[6px] border border-accent-400/40 bg-accent-500/10 px-3.5 py-2.5 text-xs text-accent-400">
              <WifiOff size={15} className="mt-0.5 shrink-0" />
              <span>Offline Local Mode active — progress saves locally in this browser.</span>
            </div>
          )}

          {offlineBlocked && (
            <div role="alert" className="flex items-start gap-2.5 rounded-[6px] border border-accent-400/40 bg-accent-500/10 px-3.5 py-2.5 text-xs text-ink-200">
              <WifiOff size={15} className="mt-0.5 shrink-0 text-accent-400" />
              <span>You are offline. First-time sign-in, account creation, and password recovery require an internet connection.</span>
            </div>
          )}

          {/* Crisp Architectural Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-white/[0.12]" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setFormError(null);
              }}
              className={`min-h-[46px] text-xs font-bold tracking-[0.14em] uppercase border-b-2 transition ${
                mode === 'login'
                  ? 'border-accent-400 text-ink-100'
                  : 'border-transparent text-ink-400 hover:text-ink-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setFormError(null);
              }}
              className={`min-h-[46px] text-xs font-bold tracking-[0.14em] uppercase border-b-2 transition ${
                mode === 'signup'
                  ? 'border-accent-400 text-ink-100'
                  : 'border-transparent text-ink-400 hover:text-ink-200'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div role="alert" className="rounded-[4px] border border-danger-500/40 bg-danger-500/10 px-3.5 py-2.5 text-xs text-danger-400">
                {formError}
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-username" className="eyebrow-label text-ink-300">
                  Hunter Codename
                </label>
                <div className="relative mt-1.5">
                  <UserIcon size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input
                    id="auth-username"
                    className="input ps-10"
                    placeholder="ShadowHunter"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    maxLength={20}
                    autoComplete="username"
                  />
                </div>
                {username.length > 0 && username.trim().length < 3 && (
                  <p className="mt-1 text-xs text-danger-400">Codename must be at least 3 characters</p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="eyebrow-label text-ink-300">
                Email
              </label>
              <div className="relative mt-1.5">
                <Mail size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  id="auth-email"
                  type="email"
                  className={`input ps-10 ${!emailValid ? '!border-danger-500/70' : ''}`}
                  placeholder="hunter@system.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setFormError(null);
                  }}
                  autoComplete="email"
                />
              </div>
              {!emailValid && <p className="mt-1 text-xs text-danger-400">Invalid email address</p>}
            </div>

            <div>
              <label htmlFor="auth-password" className="eyebrow-label text-ink-300">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  id="auth-password"
                  type={showPw ? 'text' : 'password'}
                  className={`input ps-10 pe-11 ${!passwordValid ? '!border-danger-500/70' : ''}`}
                  placeholder={mode === 'signup' ? '12+ characters, mixed character types' : '••••••••'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFormError(null);
                  }}
                  minLength={minPasswordLength}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPw(!showPw)}
                  className="absolute end-0.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-[4px] text-ink-400 hover:text-ink-100"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode === 'signup' && password.length > 0 && !isValidSignupPassword(password) && (
                <p className="mt-1 text-xs text-danger-400">
                  Use at least 12 characters with lowercase, uppercase, a number, and a symbol.
                </p>
              )}
              {mode === 'signup' && password.length > 0 && (
                <div className="mt-2">
                  <div className="flex gap-1">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className="h-1 flex-1 rounded-sm transition-all"
                        style={{ background: i < strength.score ? strength.color : 'rgba(255,255,255,0.08)' }}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-xs" style={{ color: strength.color }}>
                    {strength.label}
                  </p>
                  <p className={`mt-1 text-[11px] ${Object.values(passwordRequirements).every(Boolean) ? 'text-accent-sec-400' : 'text-ink-400'}`} aria-live="polite">
                    {Object.values(passwordRequirements).every(Boolean)
                      ? 'All password requirements met.'
                      : 'Required: 12+ characters · lowercase · uppercase · number · symbol'}
                  </p>
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="eyebrow-label text-ink-300">
                  Confirm Password
                </label>
                <div className="relative mt-1.5">
                  <Lock size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input
                    id="auth-confirm-password"
                    type={showPw ? 'text' : 'password'}
                    className={`input ps-10 ${!passwordsMatch ? '!border-danger-500/70' : ''}`}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>
                {!passwordsMatch && <p className="mt-1 text-xs text-danger-400">Passwords do not match</p>}
              </div>
            )}

            {mode === 'login' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded-sm border-white/20 bg-ink-950 accent-accent-500"
                  />
                  <span className="text-xs text-ink-300">Stay signed in</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen(true);
                    setForgotSent(false);
                  }}
                  className="min-h-[44px] text-xs font-semibold text-accent-sec-400 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button type="submit" disabled={!canSubmit} className="btn-primary w-full uppercase tracking-wider text-xs font-bold">
              {loading && <Loader2 size={16} className="animate-spin" />}
              <span>{mode === 'login' ? 'Enter STRYVEN' : 'Create Account'}</span>
              {!loading && <ArrowRight size={15} className="rtl:rotate-180" />}
            </button>
          </form>

          <p className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-center gap-1.5 text-center text-xs text-ink-400">
            <span>{mode === 'login' ? 'New to STRYVEN?' : 'Already have an account?'}</span>
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setFormError(null);
              }}
              className="font-semibold text-accent-sec-400 hover:underline min-h-[44px] inline-flex items-center"
            >
              {mode === 'login' ? 'Create an account' : 'Sign in instead'}
            </button>
          </p>
        </div>
      </div>

      <Dialog open={forgotOpen} onClose={() => setForgotOpen(false)} title="Reset Password" size="sm">
        <span className="eyebrow-label text-accent-sec-400 block mb-2">Account Recovery</span>
        {forgotSent ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-300">
              A reset link has been sent to <strong className="text-ink-100">{forgotEmail}</strong> if an account exists.
            </p>
            <button type="button" onClick={() => setForgotOpen(false)} className="btn-ghost w-full">
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleForgot} className="space-y-3.5">
            <p className="text-xs leading-5 text-ink-300">
              {cloudReady
                ? "Enter your email and we'll send you a password reset link."
                : 'Password recovery links are unavailable in offline local mode.'}
            </p>
            <input
              type="email"
              className="input"
              placeholder="hunter@system.com"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setForgotOpen(false)} className="btn-ghost">
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={!isValidEmail(forgotEmail) || forgotSending || !cloudReady || offlineBlocked}
              >
                {forgotSending ? 'Sending…' : 'Send Link'}
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
