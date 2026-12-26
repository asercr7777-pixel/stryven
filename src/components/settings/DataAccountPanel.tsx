import { AlertTriangle, CheckCircle2, Cloud, Download, KeyRound, LogOut, RefreshCw, RotateCcw, Upload, WifiOff } from 'lucide-react';
import { InstallButton } from '../pwa/InstallButton';
import { APP_VERSION } from '../../lib/version';
import type { SyncSnapshot } from '../../lib/sync';

interface DataAccountPanelProps {
  cloudConfigured: boolean;
  userEmail: string | null;
  cloudLoaded: boolean;
  cloudError: string | null;
  syncSnapshot: SyncSnapshot;
  syncingCloud: boolean;
  sendingReset: boolean;
  signingOut: boolean;
  isInstalled: boolean;
  isInstallable: boolean;
  clearingCache: boolean;
  exportingData: boolean;
  importingData: boolean;
  onRetryCloudLoad: () => void;
  onRetrySyncNow: () => void;
  onSyncCloudNow: () => void;
  onExportData: () => void;
  onSelectRestoreFile: (file: File) => void;
  onSendPasswordReset: () => void;
  onInstall: () => Promise<boolean>;
  onClearCache: () => void;
  onRequestSignOut: () => void;
  onRequestRemoveLocalData: () => void;
  onRequestReset: () => void;
}

function formatSyncTimestamp(ts: number | null): string {
  if (!ts) return 'Not yet synced';
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(ts);
}

function domainStatusLabel(status: SyncSnapshot['status'], missingMigration: boolean): string {
  if (missingMigration) return 'Migration needed';
  if (status === 'storage-error') return 'Storage error';
  if (status === 'saved') return 'Synced';
  if (status === 'local') return 'Local saved';
  if (status === 'syncing') return 'Syncing…';
  if (status === 'offline') return 'Offline';
  if (status === 'pending') return 'Pending';
  return 'Sync failed';
}

export function DataAccountPanel({
  cloudConfigured,
  userEmail,
  cloudLoaded,
  cloudError,
  syncSnapshot,
  syncingCloud,
  sendingReset,
  signingOut,
  isInstalled,
  isInstallable,
  clearingCache,
  exportingData,
  importingData,
  onRetryCloudLoad,
  onRetrySyncNow,
  onSyncCloudNow,
  onExportData,
  onSelectRestoreFile,
  onSendPasswordReset,
  onInstall,
  onClearCache,
  onRequestSignOut,
  onRequestRemoveLocalData,
  onRequestReset,
}: DataAccountPanelProps) {
  const domainRows = [
    { key: 'store', label: 'Account & Quests', state: syncSnapshot.domains.store },
    { key: 'rules', label: 'THE RULES', state: syncSnapshot.domains.rules },
    { key: 'workout', label: 'Training Split', state: syncSnapshot.domains.workout },
    { key: 'study', label: 'Study Workspace', state: syncSnapshot.domains.study },
  ];

  return (
    <div className="divide-y divide-white/[0.08]">
      {/* Cloud Sync & Queue Health Telemetry */}
      <section className="p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-ink-950/75 text-accent-sec-400">
              {cloudConfigured ? <Cloud size={18} /> : <WifiOff size={18} className="text-accent-400" />}
            </span>
            <div className="min-w-0">
              <span className="eyebrow-label text-accent-400">Data &amp; Account</span>
              <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Cloud Synchronization</h2>
              <p className="text-xs text-ink-400 mt-0.5 break-words">
                {cloudConfigured && userEmail
                  ? `Authenticated as ${userEmail}. Quests, Personal Code (THE RULES), preferences, training split, and study records sync across devices.`
                  : 'Running in offline local browser mode.'}
              </p>
              {cloudConfigured && cloudError && (
                <p className="mt-1.5 text-xs font-medium text-danger-400 break-words">{cloudError}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
            {cloudConfigured && (syncSnapshot.pendingCount > 0 || syncSnapshot.status === 'error') && (
              <button
                type="button"
                onClick={onRetrySyncNow}
                className="btn-ghost text-xs w-full sm:w-auto whitespace-nowrap shrink-0"
              >
                <RefreshCw size={14} />
                <span>Retry Sync Now</span>
              </button>
            )}
            {cloudConfigured && cloudError && (
              <button type="button" onClick={onRetryCloudLoad} className="btn-ghost text-xs w-full sm:w-auto whitespace-nowrap shrink-0">
                <RefreshCw size={14} />
                <span>Retry Load</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSyncCloudNow}
              disabled={syncingCloud || !userEmail || !cloudLoaded || !cloudConfigured}
              className="btn-primary text-xs w-full sm:w-auto whitespace-nowrap shrink-0"
            >
              <Cloud size={14} />
              <span>{!cloudConfigured ? 'Cloud Unavailable' : syncingCloud ? 'Syncing…' : 'Sync Cloud Data Now'}</span>
            </button>
          </div>
        </div>

        {/* Real-Time Sync Health Ledger */}
        {cloudConfigured && (
          <div className="border border-white/[0.09] rounded-lg bg-ink-950/55 overflow-hidden divide-y divide-white/[0.08]">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
              <div className="p-3.5">
                <span className="eyebrow-label block">Sync State</span>
                <strong
                  className={`mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-bold ${
                    syncSnapshot.status === 'saved'
                      ? 'text-accent-sec-400'
                      : syncSnapshot.status === 'error' || syncSnapshot.status === 'storage-error'
                        ? 'text-danger-400'
                        : syncSnapshot.status === 'offline' || syncSnapshot.status === 'local'
                          ? 'text-ink-300'
                          : 'text-accent-400'
                  }`}
                >
                  {syncSnapshot.status === 'saved' ? (
                    <CheckCircle2 size={13} />
                  ) : (
                    <AlertTriangle size={13} />
                  )}
                  <span>{domainStatusLabel(syncSnapshot.status, syncSnapshot.missingMigration)}</span>
                </strong>
              </div>
              <div className="p-3.5">
                <span className="eyebrow-label block">Queued Changes</span>
                <strong className="mt-1 block font-mono text-xs font-bold tabular-nums text-ink-100">
                  {syncSnapshot.pendingCount} pending
                </strong>
              </div>
              <div className="p-3.5">
                <span className="eyebrow-label block">Last Synced</span>
                <strong className="mt-1 block font-mono text-xs font-bold tabular-nums text-ink-200">
                  {formatSyncTimestamp(syncSnapshot.lastSyncedAt)}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
              {domainRows.map((row) => (
                <div key={row.key} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-300 font-medium">{row.label}</span>
                  <span
                    className={`font-mono font-semibold ${
                      row.state.status === 'saved'
                        ? 'text-accent-sec-400'
                        : row.state.status === 'error' || row.state.status === 'storage-error' || row.state.missingMigration
                          ? 'text-danger-400'
                          : row.state.status === 'local' || row.state.status === 'offline'
                            ? 'text-ink-300'
                            : 'text-accent-400'
                    }`}
                  >
                    {domainStatusLabel(row.state.status, row.state.missingMigration)}
                  </span>
                </div>
              ))}
            </div>

            {(syncSnapshot.missingMigration || syncSnapshot.lastError) && (
              <div className="px-4 py-3 bg-danger-500/[0.07] text-xs text-danger-300 flex items-start gap-2.5">
                <AlertTriangle size={15} className="shrink-0 text-danger-400 mt-0.5" />
                <span className="leading-relaxed">
                  {syncSnapshot.missingMigration
                    ? 'Cloud sync awaits pending database schema updates. Local changes remain safely queued on this device.'
                    : syncSnapshot.lastError}
                </span>
              </div>
            )}
          </div>
        )}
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

        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Export Personal Data (JSON)</strong>
            <span className="mt-0.5 block text-xs text-ink-400">
              Download a versioned backup (secret-redacted) containing quests, training, study workspace, and THE RULES.
            </span>
          </div>
          <button type="button" disabled={exportingData} onClick={onExportData} className="btn-ghost text-xs shrink-0 w-full sm:w-auto">
            <Download size={14} />
            <span>{exportingData ? 'Exporting…' : 'Export JSON Backup'}</span>
          </button>
        </div>

        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Restore from Backup (Preview)</strong>
            <span className="mt-0.5 block text-xs text-ink-400">
              Validate a STRYVEN JSON backup and preview safe restoration of THE RULES elements, personal rules, and missing Study subjects, tasks, and revisions. Historical logs are reference-only and server-authoritative XP, Rank, Streak, and Leaderboard values are never overwritten.
            </span>
          </div>
          <label className="btn-ghost text-xs shrink-0 w-full sm:w-auto cursor-pointer inline-flex items-center justify-center gap-2">
            <Upload size={14} />
            <span>{importingData ? 'Checking…' : 'Select Backup File'}</span>
            <input
              type="file"
              accept=".json,application/json"
              disabled={importingData}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) onSelectRestoreFile(file);
              }}
            />
          </label>
        </div>

        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Offline Service Worker Cache</strong>
            <span className="mt-0.5 block text-xs text-ink-400">
              Clears cached shell files and reloads fresh assets while online without modifying your progression data.
            </span>
          </div>
          <button type="button" disabled={clearingCache} onClick={onClearCache} className="btn-ghost text-xs shrink-0 w-full sm:w-auto">
            <RefreshCw size={14} className={clearingCache ? 'animate-spin' : ''} />
            <span>{clearingCache ? 'Clearing…' : 'Clear Cache & Reload'}</span>
          </button>
        </div>

        <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <strong className="block text-sm font-semibold text-ink-100">Remove Local Device Data</strong>
            <span className="mt-0.5 block text-xs text-ink-400">
              Permanently deletes this account&apos;s cached snapshots and pending offline queue from this browser only. Your cloud account stays untouched.
            </span>
          </div>
          <button type="button" onClick={onRequestRemoveLocalData} className="btn-ghost text-xs shrink-0 w-full sm:w-auto hover:!border-danger-500/40 hover:!text-danger-400">
            <RotateCcw size={14} />
            <span>Remove Local Data</span>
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
