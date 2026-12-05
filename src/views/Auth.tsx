import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { cleanSupabaseUrl } from '../lib/progression';
import heroHunterImg from '../assets/images/stryven_hero_hunter.webp';
import { toast } from '../components/ui/Toast';
import { Dialog } from '../components/ui/Dialog';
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

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong', 'Very strong'];
  const colors = ['#f43f5e', '#f43f5e', '#f59e0b', '#eab308', '#10b981', '#10b981'];
  return { score, label: labels[score], color: colors[score] };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function Auth({ initialMode = 'login', onBackToLanding }: AuthProps) {
  const { signIn, signUp, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setFormError(null);
  }, [initialMode]);

  const cloudReady = isSupabaseConfigured();
  const strength = passwordStrength(password);
  const minPasswordLength = mode === 'signup' ? 8 : 6;
  const emailValid = email === '' || isValidEmail(email);
  const passwordValid = password === '' || password.length >= minPasswordLength;
  const passwordsMatch = mode === 'login' || password === confirmPassword;
  const usernameValid = mode === 'login' || username.trim().length >= 3;
  const canSubmit =
    isValidEmail(email) &&
    password.length >= minPasswordLength &&
    passwordsMatch &&
    usernameValid &&
    !loading &&
    !oauthLoading;

  useEffect(() => {
    if (!cloudReady) {
      setGoogleEnabled(false);
      return;
    }
    const baseUrl = cleanSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
    const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
    if (!baseUrl || !anonKey) return;

    const controller = new AbortController();
    fetch(`${baseUrl}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { external?: { google?: boolean } } | null) => {
        setGoogleEnabled(Boolean(data?.external?.google));
      })
      .catch(() => {
        setGoogleEnabled(false);
      });
    return () => controller.abort();
  }, [cloudReady]);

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

  const handleGoogle = async () => {
    if (loading || oauthLoading || !googleEnabled) return;
    setOauthLoading(true);
    setFormError(null);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        setFormError(error);
        toast({ title: 'Google sign-in failed', message: error, type: 'error' });
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not start Google sign-in.';
      setFormError(msg);
      toast({ title: 'Google sign-in failed', message: msg, type: 'error' });
    } finally {
      setOauthLoading(false);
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
    <div className="relative z-10 min-h-[100dvh] grid grid-cols-1 lg:grid-cols-12 bg-canvas text-ink-100">
      {/* Left Column: Full-Viewport Atmospheric Obsidian Monolith */}
      <aside className="lg:col-span-6 relative min-h-[260px] lg:min-h-[100dvh] flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-ink-950 border-b lg:border-b-0 lg:border-r border-white/[0.1] overflow-hidden">
        <img
          src={heroHunterImg}
          alt=""
          aria-hidden="true"
          width={1200}
          height={670}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/75 to-ink-950/60"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.18] bg-elevated2 text-accent-400">
              <Shield size={18} />
            </span>
            <span className="font-display text-lg font-bold tracking-[0.18em] text-ink-100">STRYVEN</span>
          </div>

          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-md text-xs font-semibold text-ink-300 hover:bg-white/[0.06] hover:text-ink-100 transition"
            >
              <ArrowLeft size={15} />
              <span>Overview</span>
            </button>
          )}
        </div>

        <div className="relative z-10 space-y-6 my-auto py-8 max-w-lg">
          <span className="eyebrow-label text-accent-sec-400 block">Obsidian Access Gateway</span>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink-100 leading-[1.06]">
            Enter the command system for daily discipline.
          </h1>
          <p className="text-sm sm:text-base text-ink-300 leading-relaxed">
            Sync your six-day workout split, verify calendar streaks, and progress across all twenty Hunter Ranks from any device.
          </p>

          <ul className="space-y-3 text-xs sm:text-sm text-ink-300 pt-5 border-t border-white/[0.1]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>All 7 workspace modules unlocked immediately upon sign-in</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>Server-verified daily XP caps and calendar streak continuity</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>Instant privacy controls to show or hide leaderboard visibility</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 pt-4 border-t border-white/[0.1] flex items-center justify-between text-xs font-mono text-ink-400">
          <span>E-Rank</span>
          <span className="h-[1px] flex-1 mx-4 bg-white/[0.15]" aria-hidden="true" />
          <span className="text-gold-400">System Overlord</span>
        </div>
      </aside>

      {/* Right Column: Clean Unboxed Authentication Console */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <span className="eyebrow-label text-accent-400">
              {mode === 'login' ? 'Operator Sign In' : 'New Hunter Registration'}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink-100">
              {mode === 'login' ? 'Access your account' : 'Create your hunter account'}
            </h2>
          </div>

          {!cloudReady && (
            <div className="flex items-start gap-2.5 rounded-md border border-gold-500/35 bg-gold-500/10 px-3.5 py-2.5 text-xs text-gold-400">
              <WifiOff size={15} className="mt-0.5 shrink-0" />
              <span>Offline Local Mode active — progress saves locally in this browser.</span>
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
              <div role="alert" className="rounded-md border border-danger-500/40 bg-danger-500/10 px-3.5 py-2.5 text-xs text-danger-400">
                {formError}
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-username" className="eyebrow-label text-ink-300">
                  Hunter Codename
                </label>
                <div className="relative mt-1.5">
                  <UserIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input
                    id="auth-username"
                    className="input pl-10"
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
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  id="auth-email"
                  type="email"
                  className={`input pl-10 ${!emailValid ? '!border-danger-500/70' : ''}`}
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
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  id="auth-password"
                  type={showPw ? 'text' : 'password'}
                  className={`input pl-10 pr-11 ${!passwordValid ? '!border-danger-500/70' : ''}`}
                  placeholder={mode === 'signup' ? 'Minimum 8 characters' : '••••••••'}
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
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:text-ink-100"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode === 'signup' && password.length > 0 && password.length < 8 && (
                <p className="mt-1 text-xs text-danger-400">Password must be at least 8 characters</p>
              )}
              {mode === 'signup' && password.length > 0 && (
                <div className="mt-2">
                  <div className="flex gap-1">
                    {[0, 1, 2, 3, 4].map((i) => (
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
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="eyebrow-label text-ink-300">
                  Confirm Password
                </label>
                <div className="relative mt-1.5">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input
                    id="auth-confirm-password"
                    type={showPw ? 'text' : 'password'}
                    className={`input pl-10 ${!passwordsMatch ? '!border-danger-500/70' : ''}`}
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
              {!loading && <ArrowRight size={15} />}
            </button>
          </form>

          {cloudReady && googleEnabled && (
            <>
              <div className="flex items-center gap-3 font-mono text-xs uppercase tracking-widest text-ink-500">
                <span className="h-px flex-1 bg-white/10" />
                <span>OR</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <button
                type="button"
                onClick={() => void handleGoogle()}
                disabled={loading || oauthLoading}
                className="btn-ghost w-full text-xs"
              >
                {oauthLoading ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Shield size={15} className="text-accent-sec-400" />
                )}
                <span>Continue with Google</span>
              </button>
            </>
          )}

          <p className="pt-2 border-t border-white/[0.08] text-center text-xs text-ink-400">
            {mode === 'login' ? 'New to STRYVEN? ' : 'Already have an account? '}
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
                disabled={!isValidEmail(forgotEmail) || forgotSending || !cloudReady}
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
