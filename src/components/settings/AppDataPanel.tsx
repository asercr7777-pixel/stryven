import { RefreshCw, RotateCcw } from 'lucide-react';
import { InstallButton } from '../pwa/InstallButton';
import { APP_VERSION } from '../../lib/version';

interface AppDataPanelProps {
  isInstalled: boolean;
  isInstallable: boolean;
  clearingCache: boolean;
  onInstall: () => Promise<boolean>;
  onClearCache: () => void;
  onRequestReset: () => void;
}

export function AppDataPanel({
  isInstalled,
  isInstallable,
  clearingCache,
  onInstall,
  onClearCache,
  onRequestReset,
}: AppDataPanelProps) {
  return (
    <section className="space-y-5">
      <div className="sv-panel p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-ink-100">Application &amp; PWA</h2>
          <p className="text-xs text-ink-400 mt-0.5">
            Version {APP_VERSION} · Manage offline cache and home-screen installation.
          </p>
        </div>

        <div className="sv-well p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <strong className="block text-xs font-bold text-ink-100">Installable App Status</strong>
            <span className="text-xs text-ink-400">
              {isInstalled
                ? 'Installed as standalone PWA'
                : isInstallable
                  ? 'Ready to install on this device'
                  : 'Install via browser prompt or manual guide'}
            </span>
          </div>
          {!isInstalled && (
            <InstallButton isInstallable={isInstallable} isInstalled={isInstalled} onInstall={onInstall}>
              Install STRYVEN
            </InstallButton>
          )}
        </div>

        <div className="sv-well p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <strong className="block text-xs font-bold text-ink-100">Offline Service Worker Cache</strong>
            <span className="text-xs text-ink-400">
              Clears cached shell assets and reloads fresh files without touching user data.
            </span>
          </div>
          <button type="button" disabled={clearingCache} onClick={onClearCache} className="btn-ghost text-xs">
            <RefreshCw size={14} className={clearingCache ? 'animate-spin' : ''} />
            <span>{clearingCache ? 'Clearing…' : 'Clear Cache & Reload'}</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-danger-500/35 bg-danger-500/10 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-danger-500/30 bg-danger-500/15 text-danger-400">
            <RotateCcw size={18} />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-danger-400">Reset Progress State</h2>
            <p className="text-xs text-ink-300">
              Clear XP, quest history, session logs, and unlocked honors back to Level 1. Your account and 6-day training plan template are preserved.
            </p>
          </div>
        </div>
        <button type="button" onClick={onRequestReset} className="btn-danger text-xs">
          <RotateCcw size={14} />
          <span>Reset Progress State</span>
        </button>
      </div>
    </section>
  );
}
