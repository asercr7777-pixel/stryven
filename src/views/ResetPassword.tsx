import { useState } from 'react';
import { ArrowRight, Lock, Loader2, Shield, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isValidSignupPassword, SIGNUP_PASSWORD_MIN_LENGTH } from '../lib/passwordPolicy';
import { toast } from '../components/ui/Toast';
import heroHunterImg from '../assets/images/stryven_hero_hunter.webp';

export function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const valid = isValidSignupPassword(password) && password === confirm;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || loading) return;
    setLoading(true);
    setErrorMessage(null);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      const msg = error.message || 'We could not update your password. Request a new reset link and try again.';
      setErrorMessage(msg);
      toast({ title: 'Reset failed', message: msg, type: 'error' });
      return;
    }
    setDone(true);
    toast({
      title: 'Password updated',
      message: 'Your new password is active. You can enter STRYVEN now.',
      type: 'success',
    });
  };

  const enter = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('reset');
    url.searchParams.set('view', 'dashboard');
    window.location.replace(url.toString());
  };

  return (
    <div className="stryven-reset relative z-10 min-h-[100dvh] grid grid-cols-1 lg:grid-cols-12 bg-canvas text-ink-100">
      <aside className="lg:col-span-5 relative hidden lg:flex flex-col justify-between p-12 bg-ink-950 border-e border-white/[0.1] overflow-hidden">
        <img
          src={heroHunterImg}
          alt=""
          aria-hidden="true"
          width={1200}
          height={670}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_20%] opacity-42"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_24%_22%,rgba(117,69,217,0.22),transparent_62%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/76 to-ink-950/58"
        />
        <div className="relative z-10 inline-flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-white/[0.18] bg-elevated2 text-accent-400">
            <Shield size={18} />
          </span>
          <span className="font-display text-lg font-bold tracking-[0.18em] text-ink-100">STRYVEN</span>
        </div>
        <div className="relative z-10 space-y-3 my-auto">
          <span className="eyebrow-label text-accent-sec-400 block">Credential Security</span>
          <h2 className="font-display text-3xl font-bold text-ink-100 leading-tight">
            Establish a strong credential before re-entering the console.
          </h2>
          <p className="text-sm text-ink-300 leading-relaxed">
            Your daily quests, six-day strength records, rank rewards, and streak logs remain safely bound to your account.
          </p>
        </div>
        <div className="relative z-10 pt-4 border-t border-white/[0.1] text-xs font-mono text-ink-400">
          Minimum 12 characters · uppercase · lowercase · number · symbol
        </div>
      </aside>

      <div className="stryven-reset-form lg:col-span-7 flex items-center justify-center p-5 sm:p-10 lg:p-14">
        <div className="sv-monolith w-full max-w-md p-6 sm:p-8 space-y-6">
          <div className="pb-5 border-b border-white/[0.1] space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-accent-400/35 bg-accent-500/12">
                <ShieldCheck className="text-accent-400" size={20} />
              </div>
              <div>
                <span className="eyebrow-label text-accent-sec-400 block">Account Security</span>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100">Reset password</h1>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-ink-300 leading-relaxed">
              Choose a password with at least 12 characters, including uppercase, lowercase, a number, and a symbol.
            </p>
          </div>

          {errorMessage && (
            <div role="alert" className="rounded-[4px] border border-danger-500/40 bg-danger-500/12 px-3.5 py-2.5 text-xs text-danger-400">
              {errorMessage}
            </div>
          )}

          {done ? (
            <div className="space-y-4">
              <div role="status" className="rounded-[6px] border border-accent-sec-400/40 bg-accent-sec-500/12 px-3.5 py-2.5 text-xs text-ink-100">
                Your new password is active. You can enter STRYVEN now.
              </div>
              <button type="button" onClick={enter} className="btn-primary w-full uppercase tracking-wider text-xs font-bold">
                <span>Enter STRYVEN</span>
                <ArrowRight size={15} className="rtl:rotate-180" />
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label htmlFor="reset-password" className="eyebrow-label text-ink-300">
                  New password
                </label>
                <div className="relative mt-1.5">
                  <Lock size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input
                    id="reset-password"
                    className="input ps-10 pe-12"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={SIGNUP_PASSWORD_MIN_LENGTH}
                    required
                    autoComplete="new-password"
                    placeholder="12+ characters with mixed character types"
                  />
                  <button
                    type="button"
                    aria-label={show ? 'Hide password' : 'Show password'}
                    onClick={() => setShow(!show)}
                    className="absolute end-0.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-[4px] text-ink-400 hover:text-ink-100 transition-colors"
                  >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reset-confirm" className="eyebrow-label text-ink-300">
                  Confirm password
                </label>
                <input
                  id="reset-confirm"
                  className="input mt-1.5"
                  type={show ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                />
              </div>

              {confirm && password !== confirm && <p className="text-xs text-danger-400">Passwords do not match.</p>}

              <button type="submit" disabled={!valid || loading} className="btn-primary w-full uppercase tracking-wider text-xs font-bold">
                {loading ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={17} />}
                <span>Update password</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
