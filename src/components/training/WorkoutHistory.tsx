import { ChevronDown, ChevronUp, Clock, History } from 'lucide-react';
import { EmptyState } from '../ui/EmptyState';
import type { WorkoutHistoryEntry } from './types';

interface WorkoutHistoryProps {
  history: WorkoutHistoryEntry[];
  expandedHistoryId: string | null;
  onToggleExpand: (id: string) => void;
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: 'short',
  }).format(timestamp);
}

function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export function WorkoutHistory({
  history,
  expandedHistoryId,
  onToggleExpand,
}: WorkoutHistoryProps) {
  return (
    <section className="border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
      <div className="p-5 sm:p-6 flex items-center gap-3 border-b border-white/[0.08]">
        <History size={18} className="text-accent-400 shrink-0" />
        <div>
          <h2 className="font-display text-lg font-bold text-ink-100">Workout History</h2>
          <p className="text-xs text-ink-400">
            Duration, time, and completed sets are preserved for every saved session.
          </p>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<History size={20} />}
            title="No completed sessions yet"
            description="Start the workout timer above and finish a session to record your first log."
          />
        </div>
      ) : (
        <div className="divide-y divide-white/[0.08]">
          {history.slice(0, 8).map((entry) => {
            const hasDetails = Array.isArray(entry.exerciseResults) && entry.exerciseResults.length > 0;
            const expanded = expandedHistoryId === entry.id;
            return (
              <div key={entry.id} className="px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-500/10 text-accent-400">
                    <Clock size={16} />
                  </div>
                  <div className="flex-1 min-w-[140px]">
                    <p className="font-semibold text-sm text-ink-100">{entry.dayName}</p>
                    <p className="text-xs text-ink-400">{formatDate(entry.completedAt)}</p>
                    {typeof entry.completedExercises === 'number' && (
                      <p className="text-xs font-mono tabular-nums text-ink-400 mt-0.5">
                        {entry.completedExercises}/{entry.totalExercises ?? entry.completedExercises} exercises ·{' '}
                        {entry.exerciseResults?.reduce((sum, exercise) => sum + exercise.completedSets, 0) ?? 0} sets logged
                      </p>
                    )}
                  </div>
                  <div className="text-sm font-mono font-bold tabular-nums text-ink-100">
                    {formatDuration(entry.durationSeconds)}
                  </div>
                  {hasDetails && (
                    <button
                      type="button"
                      className="btn-ghost px-3 text-xs"
                      aria-expanded={expanded}
                      aria-label={expanded ? `Hide details for ${entry.dayName}` : `Show details for ${entry.dayName}`}
                      onClick={() => onToggleExpand(entry.id)}
                    >
                      {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      <span>Details</span>
                    </button>
                  )}
                </div>

                {expanded && hasDetails && (
                  <div className="mt-3 pt-3 border-t border-white/[0.08] divide-y divide-white/[0.06]">
                    {entry.exerciseResults!.map((ex) => (
                      <div
                        key={ex.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-300 py-2"
                      >
                        <span className="font-medium text-ink-100">
                          {ex.done ? '✓ ' : ''}
                          {ex.name}
                        </span>
                        <span className="font-mono tabular-nums text-ink-400">
                          {ex.completedSets}/{ex.sets} sets · target {ex.reps}
                          {ex.actualReps ? ` · actual ${ex.actualReps}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
