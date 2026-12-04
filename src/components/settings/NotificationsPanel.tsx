import { Volume2, VolumeX } from 'lucide-react';
import type { NotificationSettings } from '../../store/types';

interface NotificationsPanelProps {
  soundEnabled: boolean;
  notifications: NotificationSettings;
  onToggleSound: () => void;
  onUpdateNotification: (key: keyof NotificationSettings, value: boolean) => void;
}

const REMINDER_FLAGS: { id: keyof NotificationSettings; label: string }[] = [
  { id: 'workout', label: 'Workout Reminders' },
  { id: 'tasks', label: 'Daily Quest Reminders' },
  { id: 'water', label: 'Hydration Reminders' },
  { id: 'reading', label: 'Reading Reminders' },
  { id: 'sleep', label: 'Rest & Sleep Schedule' },
  { id: 'prayer', label: 'Spiritual Practice' },
];

export function NotificationsPanel({
  soundEnabled,
  notifications,
  onToggleSound,
  onUpdateNotification,
}: NotificationsPanelProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-5">
      <div className="sv-well p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-500/15 text-accent-400">
            {soundEnabled ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-ink-100">System Audio &amp; WebAudio SFX</h2>
            <p className="text-xs text-ink-400">
              Synthesized audio chimes when confirming quests, completing workouts, and ranking up.
            </p>
          </div>
        </div>
        <button type="button" onClick={onToggleSound} className={soundEnabled ? 'btn-primary text-xs' : 'btn-ghost text-xs'}>
          {soundEnabled ? 'Enabled' : 'Muted'}
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="font-display text-base font-bold text-ink-100">Synced Reminder Preference Flags</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            Preference flags saved to your profile. Browser push alerts depend on system notification permissions.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {REMINDER_FLAGS.map((item) => {
            const isEnabled = notifications[item.id];
            return (
              <button
                key={String(item.id)}
                type="button"
                aria-pressed={isEnabled}
                onClick={() => onUpdateNotification(item.id, !isEnabled)}
                className={`flex items-center justify-between rounded-xl border px-3.5 min-h-[48px] text-left transition ${
                  isEnabled ? 'border-accent-500/45 bg-accent-500/12' : 'border-white/[0.1] bg-ink-950/60 hover:border-white/25'
                }`}
              >
                <span className="text-xs font-medium text-ink-200">{item.label}</span>
                <span
                  className={`font-mono text-xs font-bold px-2.5 py-1 rounded-md ${
                    isEnabled ? 'bg-accent-sec-500/15 text-accent-sec-400 border border-accent-sec-500/35' : 'bg-white/5 text-ink-500'
                  }`}
                >
                  {isEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
