import { AlertTriangle, Check, CloudOff, HardDrive, Loader2, RefreshCw } from 'lucide-react';
import { useStore } from '../../store/useStore';

interface SyncStatusBadgeProps {
  compact?: boolean;
}

export function SyncStatusBadge({ compact = false }: SyncStatusBadgeProps) {
  const { syncSnapshot, retrySyncNow } = useStore();
  const { status, pendingCount, detail, missingMigration } = syncSnapshot;

  const isBusy = status === 'syncing';
  const isStorageError = status === 'storage-error';
  const isError = status === 'error';
  const isOffline = status === 'offline';
  const isPending = status === 'pending';
  const isLocal = status === 'local';

  const toneClass = isStorageError || isError
    ? 'border-danger-500/40 bg-danger-500/12 text-danger-400 hover:bg-danger-500/18'
    : isOffline
      ? 'border-[#273252] bg-[#11182B] text-ink-300 hover:border-accent-400/50'
      : isLocal
        ? 'border-[#273252] bg-[#0D1222] text-ink-200 hover:border-accent-400/50'
        : isPending
          ? 'border-accent-sec-400/40 bg-accent-sec-500/12 text-accent-sec-400 hover:bg-accent-sec-500/18'
          : isBusy
            ? 'border-accent-400/40 bg-accent-500/12 text-accent-400'
            : 'border-[#273252] bg-[#0D1222] text-accent-sec-400 hover:border-accent-sec-400/50';

  const label = isStorageError
    ? compact
      ? 'Storage'
      : 'Storage Error'
    : isOffline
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
            : isLocal
              ? compact
                ? 'Local'
                : 'Local Saved'
              : 'Synced';

  const icon = isBusy ? (
    <Loader2 size={13} className="animate-spin shrink-0" />
  ) : isStorageError || isError ? (
    <AlertTriangle size={13} className="shrink-0" />
  ) : isOffline ? (
    <CloudOff size={13} className="shrink-0" />
  ) : isLocal ? (
    <HardDrive size={13} className="shrink-0" />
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
      {(isError || isStorageError || isPending) && !compact && (
        <span className="ml-0.5 underline underline-offset-2 text-xs">Retry</span>
      )}
    </button>
  );
}
