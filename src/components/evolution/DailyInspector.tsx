import { BookOpen, CalendarDays, CheckCircle2, Save } from 'lucide-react';
import { formatDuration } from '../../lib/format';
import type { CustomTask, MainTask, WorkoutSessionRecord } from '../../store/types';

interface DailyInspectorProps {
  selectedDate: string;
  today: string;
  onSelectDate: (next: string) => void;
  selectedXp: number;
  selectedTasks: number;
  selectedWorkoutCount: number;
  selectedDuration: number;
  completedCore: MainTask[];
  completedCustom: CustomTask[];
  selectedSessions: WorkoutSessionRecord[];
  noteDraft: string;
  onNoteDraftChange: (value: string) => void;
  onSaveNote: () => void;
}

function prettyDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function DailyInspector({
  selectedDate,
  today,
  onSelectDate,
  selectedXp,
  selectedTasks,
  selectedWorkoutCount,
  selectedDuration,
  completedCore,
  completedCustom,
  selectedSessions,
  noteDraft,
  onNoteDraftChange,
  onSaveNote,
}: DailyInspectorProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow-label text-accent-sec-400 flex items-center gap-1.5">
            <CalendarDays size={13} /> Daily Log Inspector
          </p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">{prettyDate(selectedDate)}</h2>
        </div>
        <input
          aria-label="Select date to inspect"
          type="date"
          value={selectedDate}
          max={today}
          onChange={(e) => onSelectDate(e.target.value || today)}
          className="input !w-auto font-mono text-xs"
          style={{ colorScheme: 'dark' }}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="sv-well p-3">
          <span className="eyebrow-label">XP Earned</span>
          <strong className="mt-1 block font-display text-lg font-bold tabular-nums text-ink-100">
            {selectedXp.toLocaleString()}
          </strong>
        </div>
        <div className="sv-well p-3">
          <span className="eyebrow-label">Quests</span>
          <strong className="mt-1 block font-display text-lg font-bold tabular-nums text-ink-100">
            {selectedTasks}
          </strong>
        </div>
        <div className="sv-well p-3">
          <span className="eyebrow-label">Workouts</span>
          <strong className="mt-1 block font-display text-lg font-bold tabular-nums text-ink-100">
            {selectedWorkoutCount}
          </strong>
        </div>
        <div className="sv-well p-3">
          <span className="eyebrow-label">Duration</span>
          <strong className="mt-1 block font-display text-lg font-bold tabular-nums text-ink-100">
            {formatDuration(selectedDuration)}
          </strong>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
        <div className="sv-well p-4 space-y-2.5">
          <h3 className="font-display text-sm font-bold text-ink-100">Recorded Quests &amp; Sessions</h3>
          {completedCore.length + completedCustom.length + selectedSessions.length > 0 ? (
            <div className="space-y-1.5">
              {[...completedCore, ...completedCustom].map((task) => (
                <div key={task.id} className="flex items-center gap-2.5 text-xs rounded-lg bg-ink-950/60 px-3 py-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span className="text-ink-100 font-medium truncate">{task.label}</span>
                </div>
              ))}
              {selectedSessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 text-xs rounded-lg bg-ink-950/60 px-3 py-2">
                  <span className="text-ink-100 font-medium">{s.type.toUpperCase()} Training</span>
                  <span className="font-mono text-ink-400 tabular-nums">{formatDuration(s.durationSeconds)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-400 py-3">No activity recorded for this date.</p>
          )}
        </div>

        <div className="sv-well p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-ink-100 flex items-center gap-2">
              <BookOpen size={15} className="text-accent-sec-400" /> Daily Note
            </h3>
            <button type="button" onClick={onSaveNote} className="btn-primary !min-h-[38px] px-3 text-xs">
              <Save size={14} />
              <span>Save Note</span>
            </button>
          </div>
          <textarea
            rows={4}
            aria-label="Daily reflection note"
            value={noteDraft}
            onChange={(e) => onNoteDraftChange(e.target.value)}
            placeholder="Write reflections, training cues, or adjustments for this date…"
            className="input resize-y min-h-[100px]"
            maxLength={1000}
          />
        </div>
      </div>
    </section>
  );
}
