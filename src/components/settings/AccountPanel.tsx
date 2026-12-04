import { Cloud, RefreshCw, WifiOff } from 'lucide-react';

interface AccountPanelProps {
  cloudConfigured: boolean;
  userEmail: string | null;
  cloudLoaded: boolean;
  cloudError: string | null;
  syncingCloud: boolean;
  onRetryCloudLoad: () => void;
  onSyncCloudNow: () => void;
}

export function AccountPanel({
  cloudConfigured,
  userEmail,
  cloudLoaded,
  cloudError,
  syncingCloud,
  onRetryCloudLoad,
  onSyncCloudNow,
}: AccountPanelProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent-sec-500/30 bg-accent-sec-500/10 text-accent-sec-400">
          {cloudConfigured ? <Cloud size={20} /> : <WifiOff size={20} className="text-gold-400" />}
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-ink-100">Account &amp; Cloud Sync</h2>
          <p className="text-xs text-ink-400">
            {cloudConfigured
              ? 'Synchronize your Hunter state, quests, and workout logs with Supabase Cloud.'
              : 'Running in offline local browser mode.'}
          </p>
        </div>
      </div>

      <div className="sv-well p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="eyebrow-label block">Connection Status</span>
          <strong className="mt-1 block text-sm text-ink-100">
            {cloudConfigured && userEmail ? `Connected (${userEmail})` : 'Offline Local Mode'}
          </strong>
          {cloudConfigured && cloudError && (
            <span className="mt-1 block text-xs text-danger-400">{cloudError}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {cloudConfigured && cloudError && (
            <button type="button" onClick={onRetryCloudLoad} className="btn-ghost text-xs">
              <RefreshCw size={14} />
              <span>Retry Cloud Load</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSyncCloudNow}
            disabled={syncingCloud || !userEmail || !cloudLoaded || !cloudConfigured}
            className="btn-primary text-xs"
          >
            <Cloud size={15} />
            <span>{!cloudConfigured ? 'Cloud Unavailable' : syncingCloud ? 'Syncing…' : 'Sync Cloud Data Now'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
