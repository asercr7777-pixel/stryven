import type { NotificationSettings } from '../../store/types';
import { ToggleRow } from './SharedControls';

interface NotificationsPanelProps {
  notifications: NotificationSettings;
  onUpdateNotification: (key: keyof NotificationSettings, value: boolean) => void;
}

const REMINDER_FLAGS: {
  id: keyof NotificationSettings;
  label: string;
  description: string;
}[] = [
  {
    id: 'workout',
    label: 'Workout Reminders',
    description: 'Preference flag for daily strength and conditioning schedule alerts.',
  },
  {
    id: 'tasks',
    label: 'Daily Quest Reminders',
    description: 'Preference flag for uncompleted core and extra quests before daily reset.',
  },
  {
    id: 'water',
    label: 'Hydration Reminders',
    description: 'Preference flag for daily fluid intake checkpoints.',
  },
  {
    id: 'reading',
    label: 'Reading Reminders',
    description: 'Preference flag for focused study and reading blocks.',
  },
  {
    id: 'sleep',
    label: 'Rest & Sleep Schedule',
    description: 'Preference flag for recovery wind-down timing.',
  },
  {
    id: 'prayer',
    label: 'Spiritual Practice',
    description: 'Preference flag for daily mindfulness and spiritual commitments.',
  },
];

export function NotificationsPanel({ notifications, onUpdateNotification }: NotificationsPanelProps) {
  const enabledCount = REMINDER_FLAGS.filter((item) => Boolean(notifications[item.id])).length;

  return (
    <div className="divide-y divide-white/[0.08]">
      <section className="p-6 sm:p-7 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="eyebrow-label text-accent-400">Notifications</span>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Reminder Preferences</h2>
          </div>
          <span className="font-mono text-xs tabular-nums text-ink-300">
            {enabledCount} / {REMINDER_FLAGS.length} enabled
          </span>
        </div>
        <p className="text-xs text-ink-400 leading-relaxed max-w-2xl">
          Synced reminder preference flags saved to your Hunter profile. Device push delivery depends on your browser&apos;s system notification permissions.
        </p>
      </section>

      <section className="px-6 sm:px-7 py-2 divide-y divide-white/[0.08]">
        {REMINDER_FLAGS.map((item) => {
          const isEnabled = Boolean(notifications[item.id]);
          return (
            <ToggleRow
              key={String(item.id)}
              label={item.label}
              description={item.description}
              enabled={isEnabled}
              onToggle={() => onUpdateNotification(item.id, !isEnabled)}
            />
          );
        })}
      </section>
    </div>
  );
}
