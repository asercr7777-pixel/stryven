import { AlertTriangle, Check, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import { useStore } from '../../store/useStore';

interface SyncStatusBadgeProps {
  compact?: boolean;
}

export function SyncStatusBadge({ compact = false }: SyncStatusBadgeProps) {
  const { syncSnapshot, retrySyncNow } = useStore();
  const { status, pendingCount, detail, missingMigration } = syncSnapshot;

  const isBusy = status === 'syncing';
  const isError = status === 'error';
  const isOffline = status === 'offline';
  const isPending = status === 'pending';

  const toneClass = isError
    ? 'border-danger-500/40 bg-danger-500/12 text-danger-400 hover:bg-danger-500/18'
    : isOffline
      ? 'border-amber-400/40 bg-amber-500/12 text-amber-300 hover:bg-amber-500/18'
      : isPending
        ? 'border-accent-sec-400/40 bg-accent-sec-500/10 text-accent-sec-400 hover:bg-accent-sec-500/16'
        : isBusy
          ? 'border-accent-400/35 bg-accent-500/10 text-accent-400'
          : 'border-white/[0.1] bg-elevated1/75 text-emerald-300 hover:border-white/[0.22]';

  const label = isOffline
    ? compact
      ? 'Offline'
      : pendingCount > 0
        ? `Offline (${pendingCount})`
        : 'Offline'
    : isBusy
      ? 'Syncing…'
      : isError
        ? missingMigration
          ? compact
            ? 'DB Sync'
            : 'Migration Needed'
          : 'Sync Failed'
        : isPending
          ? `Pending (${pendingCount})`
          : 'Synced';

  const icon = isBusy ? (
    <Loader2 size={13} className="animate-spin shrink-0" />
  ) : isOffline ? (
    <CloudOff size={13} className="shrink-0" />
  ) : isError ? (
    <AlertTriangle size={13} className="shrink-0" />
  ) : isPending ? (
    <RefreshCw size={13} className="shrink-0" />
  ) : (
    <Check size={13} className="shrink-0" />
  );

  return (
    <button
      type="button"
      onClick={() => void retrySyncNow()}
      disabled={isBusy}
      title={`${detail} · Click to sync now`}
      aria-label={`Sync status: ${detail}. Click to retry sync.`}
      data-sync-status={status}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-mono tabular-nums transition min-h-[36px] whitespace-nowrap shrink-0 ${toneClass}`}
    >
      {icon}
      <span>{label}</span>
      {(isError || isPending) && !compact && (
        <span className="ml-0.5 underline underline-offset-2 text-[11px]">Retry</span>
      )}
    </button>
  );
}
