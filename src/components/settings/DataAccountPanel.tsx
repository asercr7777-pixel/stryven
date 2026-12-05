import { Cloud, KeyRound, LogOut, RefreshCw, RotateCcw, WifiOff } from 'lucide-react';
import { InstallButton } from '../pwa/InstallButton';
import { APP_VERSION } from '../../lib/version';

interface DataAccountPanelProps {
  cloudConfigured: boolean;
  userEmail: string | null;
  cloudLoaded: boolean;
  cloudError: string | null;
  syncingCloud: boolean;
  sendingReset: boolean;
  signingOut: boolean;
  isInstalled: boolean;
  isInstallable: boolean;
  clearingCache: boolean;
  onRetryCloudLoad: () => void;
  onSyncCloudNow: () => void;
  onSendPasswordReset: () => void;
  onInstall: () => Promise<boolean>;
  onClearCache: () => void;
  onRequestSignOut: () => void;
  onRequestReset: () => void;
}

export function DataAccountPanel({
  cloudConfigured,
  userEmail,
  cloudLoaded,
  cloudError,
  syncingCloud,
  sendingReset,
  signingOut,
  isInstalled,
  isInstallable,
  clearingCache,
  onRetryCloudLoad,
  onSyncCloudNow,
  onSendPasswordReset,
  onInstall,
  onClearCache,
  onRequestSignOut,
  onRequestReset,
}: DataAccountPanelProps) {
  return (
    <div className="divide-y divide-white/[0.08]">
      {/* Cloud Sync */}
      <section className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-ink-950/75 text-accent-sec-400">
              {cloudConfigured ? <Cloud size={18} /> : <WifiOff size={18} className="text-gold-400" />}
            </span>
            <div className="min-w-0">
              <span className="eyebrow-label text-accent-400">Data &amp; Account</span>
              <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Cloud Synchronization</h2>
              <p className="text-xs text-ink-400 mt-0.5 break-words">
                {cloudConfigured && userEmail
                  ? `Authenticated as ${userEmail}. Progression state and sessions sync automatically.`
                  : 'Running in offline local browser mode.'}
              </p>
              {cloudConfigured && cloudError && (
                <p className="mt-1.5 text-xs font-medium text-danger-400 break-words">{cloudError}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {cloudConfigured && cloudError && (
              <button type="button" onClick={onRetryCloudLoad} className="btn-ghost text-xs w-full sm:w-auto">
                <RefreshCw size={14} />
                <span>Retry Load</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSyncCloudNow}
              disabled={syncingCloud || !userEmail || !cloudLoaded || !cloudConfigured}
              className="btn-primary text-xs w-full sm:w-auto"
            >
              <Cloud size={14} />
              <span>{!cloudConfigured ? 'Cloud Unavailable' : syncingCloud ? 'Syncing…' : 'Sync Cloud Data Now'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Account Credentials & Session */}
      <section className="p-4 sm:p-6 space-y-1 divide-y divide-white/[0.08]">
        <div className="pb-4">
          <h3 className="font-display text-base font-bold text-ink-100">Credentials &amp; Session</h3>
          <p className="text-xs text-ink-400 mt-0.5">Manage account recovery emails and your active device session.</p>
        </div>

        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Password Recovery</strong>
            <span className="mt-0.5 block text-xs text-ink-400 break-words">
              {cloudConfigured && userEmail
                ? `Send a password reset link to ${userEmail}.`
                : 'Requires an active cloud email session.'}
            </span>
          </div>
          <button
            type="button"
            disabled={sendingReset || !userEmail || !cloudConfigured}
            onClick={onSendPasswordReset}
            className="btn-ghost text-xs shrink-0 w-full sm:w-auto"
          >
            <KeyRound size={14} />
            <span>{sendingReset ? 'Sending…' : 'Request Password Reset'}</span>
          </button>
        </div>

        <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Active Device Session</strong>
            <span className="mt-0.5 block text-xs text-ink-400">
              End your session on this browser. All synchronized progress stays stored in your account.
            </span>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={onRequestSignOut}
            className="btn-ghost text-xs shrink-0 w-full sm:w-auto hover:!border-danger-500/40 hover:!text-danger-400"
          >
            <LogOut size={14} />
            <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
          </button>
        </div>
      </section>

      {/* Application & PWA Storage */}
      <section className="p-4 sm:p-6 space-y-1 divide-y divide-white/[0.08]">
        <div className="pb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-ink-100">Application &amp; Offline Storage</h3>
            <p className="text-xs text-ink-400 mt-0.5">Manage PWA installation and browser shell caching.</p>
          </div>
          <span className="font-mono text-xs text-ink-300 tabular-nums">Build v{APP_VERSION}</span>
        </div>

        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Installable App Status</strong>
            <span className="mt-0.5 block text-xs text-ink-400">
              {isInstalled
                ? 'Installed as standalone PWA on this device.'
                : isInstallable
                  ? 'Ready to install to your home screen or desktop.'
                  : 'Use your browser install menu or guidance prompt.'}
            </span>
          </div>
          {!isInstalled && (
            <InstallButton isInstallable={isInstallable} isInstalled={isInstalled} onInstall={onInstall} className="w-full sm:w-auto">
              Install STRYVEN
            </InstallButton>
          )}
        </div>

        <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Offline Service Worker Cache</strong>
            <span className="mt-0.5 block text-xs text-ink-400">
              Clears cached shell files and reloads fresh assets without modifying your progression data.
            </span>
          </div>
          <button type="button" disabled={clearingCache} onClick={onClearCache} className="btn-ghost text-xs shrink-0 w-full sm:w-auto">
            <RefreshCw size={14} className={clearingCache ? 'animate-spin' : ''} />
            <span>{clearingCache ? 'Clearing…' : 'Clear Cache & Reload'}</span>
          </button>
        </div>
      </section>

      {/* Danger Zone */}
      <section className="p-4 sm:p-6 bg-danger-500/[0.05] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 max-w-xl">
          <span className="eyebrow-label text-danger-400 block">Danger Zone</span>
          <h3 className="mt-1 font-display text-base font-bold text-ink-100">Reset Progress State</h3>
          <p className="mt-0.5 text-xs text-ink-300 leading-relaxed">
            Clears XP, quest completion history, session logs, and unlocked honors back to Level 1. Your account credentials and 6-day training template remain preserved.
          </p>
        </div>
        <button type="button" onClick={onRequestReset} className="btn-danger text-xs shrink-0 w-full sm:w-auto">
          <RotateCcw size={14} />
          <span>Reset Progress State</span>
        </button>
      </section>
    </div>
  );
}
