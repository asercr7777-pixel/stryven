import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, History } from 'lucide-react';
import { formatStudyDuration, type StudySession } from '../../lib/study';
import { EmptyState } from '../ui/EmptyState';

interface StudyHistoryListProps {
  sessions: StudySession[];
  limit?: number;
}

function formatSessionTimestamp(ms: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ms);
}

export function StudyHistoryList({ sessions, limit = 25 }: StudyHistoryListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const visible = sessions.slice(0, limit);

  return (
    <section className="sv-panel overflow-hidden" aria-label="Study session history">
      <div className="p-5 sm:p-6 flex items-center justify-between gap-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <History size={18} className="text-accent-sec-400 shrink-0" />
          <div>
            <h2 className="font-display text-lg font-bold text-ink-100">Study Session Log</h2>
            <p className="text-xs text-ink-400">Completed focus blocks, notes, and earned XP.</p>
          </div>
        </div>
        <span className="font-mono text-xs tabular-nums text-ink-400">{sessions.length} total</span>
      </div>

      {visible.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<BookOpen size={19} />}
            title="No study sessions recorded yet"
            description="Start the study timer above and log a block of at least 60 seconds."
          />
        </div>
      ) : (
        <div className="divide-y divide-white/[0.08]">
          {visible.map((session) => {
            const hasNotes = Boolean(session.notes && session.notes.trim().length > 0);
            const isExpanded = expandedId === session.id;
            return (
              <div key={session.id} className="px-4 sm:px-6 py-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className="h-9 w-1.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: session.subjectColor || '#38bdf8' }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-ink-100 truncate">
                      {session.subjectTitle || 'Unassigned Focus'}
                    </p>
                    <p className="text-xs font-mono text-ink-400 mt-0.5 tabular-nums">
                      {formatSessionTimestamp(session.endedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 ml-auto">
                    {session.xpAwarded > 0 && (
                      <span className="font-mono text-xs font-bold tabular-nums text-accent-400 border border-accent-500/25 bg-accent-500/10 px-2 py-0.5 rounded-[3px]">
                        +{session.xpAwarded} XP
                      </span>
                    )}
                    <span className="font-mono text-sm font-bold tabular-nums text-ink-100">
                      {formatStudyDuration(session.durationSeconds)}
                    </span>
                    {hasNotes && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : session.id)}
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? 'Hide session notes' : 'Show session notes'}
                        className="btn-ghost !min-h-[34px] !px-2.5 text-xs"
                      >
                        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        <span>Notes</span>
                      </button>
                    )}
                  </div>
                </div>
                {isExpanded && hasNotes && (
                  <p className="mt-3 pl-4 border-l-2 border-white/[0.12] text-xs text-ink-300 leading-relaxed whitespace-pre-wrap break-words">
                    {session.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
