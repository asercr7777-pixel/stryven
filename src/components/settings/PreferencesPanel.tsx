import { Volume2, VolumeX } from 'lucide-react';
import type { MainTask } from '../../store/types';
import { ToggleRow } from './SharedControls';

interface PreferencesPanelProps {
  soundEnabled: boolean;
  mainTasks: MainTask[];
  onToggleSound: () => void;
  onToggleMainTask: (id: string, enabled: boolean) => void;
}

export function PreferencesPanel({
  soundEnabled,
  mainTasks,
  onToggleSound,
  onToggleMainTask,
}: PreferencesPanelProps) {
  const orderedTasks = [...mainTasks].sort((a, b) => a.order - b.order);
  const activeCount = orderedTasks.filter((t) => t.enabled).length;

  return (
    <div className="divide-y divide-white/[0.08]">
      <section className="p-6 sm:p-7 space-y-2">
        <span className="eyebrow-label text-accent-400">Preferences</span>
        <h2 className="font-display text-xl font-bold text-ink-100">System Audio &amp; Daily Routine</h2>
        <p className="text-xs text-ink-400">
          Control synthesized WebAudio feedback and choose which core quests appear in your daily ledger.
        </p>

        <div className="pt-3 divide-y divide-white/[0.08]">
          <div className="flex items-center gap-3 pb-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-ink-950/75 text-accent-400">
              {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} className="text-ink-400" />}
            </span>
            <div className="flex-1 min-w-0">
              <ToggleRow
                label="System Audio & WebAudio SFX"
                description="Synthesized confirmation chimes when completing quests, saving workouts, and unlocking ranks."
                enabled={soundEnabled}
                onToggle={onToggleSound}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="p-6 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-ink-100">Active Core Quests</h3>
            <p className="text-xs text-ink-400 mt-0.5">
              Enable or pause core protocol quests synced with your Daily Ledger.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-ink-300">
            {activeCount} / {orderedTasks.length} active
          </span>
        </div>

        <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {orderedTasks.map((task) => {
            const disableTurnOff = task.enabled && activeCount <= 1;
            return (
              <div key={task.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1 flex items-center gap-3">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-ink-950/70 text-base"
                    aria-hidden="true"
                  >
                    {task.emoji || '◆'}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm font-semibold text-ink-100 truncate">{task.label}</strong>
                      <span className="font-mono text-xs text-accent-sec-400 tabular-nums">+{task.points} XP</span>
                    </div>
                    {task.description ? (
                      <p className="mt-0.5 text-xs text-ink-400 truncate">{task.description}</p>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={task.enabled}
                  aria-label={`Include ${task.label}`}
                  disabled={disableTurnOff}
                  title={disableTurnOff ? 'At least one core quest must remain active.' : undefined}
                  onClick={() => onToggleMainTask(task.id, !task.enabled)}
                  className={`group relative inline-flex h-11 w-14 shrink-0 items-center justify-center focus-visible:outline-none ${
                    disableTurnOff ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  <span
                    className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                      task.enabled
                        ? 'border-accent-400/70 bg-accent-500'
                        : 'border-white/[0.18] bg-ink-950/90 group-hover:border-white/30'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${
                        task.enabled ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
