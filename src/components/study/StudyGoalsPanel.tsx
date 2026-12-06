import { useEffect, useState, type FormEvent } from 'react';
import { Save, Target } from 'lucide-react';
import type { StudyAnalytics, StudyGoals } from '../../lib/study';
import { ProgressBar } from '../ui/ProgressBar';
import { toast } from '../ui/Toast';

interface StudyGoalsPanelProps {
  goals: StudyGoals;
  analytics: StudyAnalytics;
  onSaveGoals: (patch: Partial<StudyGoals>) => void;
}

export function StudyGoalsPanel({ goals, analytics, onSaveGoals }: StudyGoalsPanelProps) {
  const [dailyInput, setDailyInput] = useState(String(goals.dailyTargetMinutes));
  const [weeklyInput, setWeeklyInput] = useState(String(goals.weeklyTargetMinutes));

  useEffect(() => {
    setDailyInput(String(goals.dailyTargetMinutes));
    setWeeklyInput(String(goals.weeklyTargetMinutes));
  }, [goals.dailyTargetMinutes, goals.weeklyTargetMinutes]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSaveGoals({
      dailyTargetMinutes: Number(dailyInput),
      weeklyTargetMinutes: Number(weeklyInput),
    });
    toast({ title: 'Study targets saved', type: 'success' });
  }

  return (
    <section className="p-5 sm:p-6 flex flex-col justify-between gap-5 h-full" aria-label="Study targets">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="eyebrow-label text-accent-400 block">Pace Control</span>
          <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Daily &amp; Weekly Goals</h2>
        </div>
        <Target size={18} className="text-accent-400 shrink-0 mt-1" />
      </div>

      <div className="space-y-4">
        <ProgressBar
          value={analytics.dailyGoalPercent}
          label="Today's Focus"
          valueText={`${analytics.todayMinutes} / ${goals.dailyTargetMinutes} min (${analytics.dailyGoalPercent}%)`}
          tone="accent"
        />
        <ProgressBar
          value={analytics.weeklyGoalPercent}
          label="Weekly Focus"
          valueText={`${analytics.weeklyMinutes} / ${goals.weeklyTargetMinutes} min (${analytics.weeklyGoalPercent}%)`}
          tone="emerald"
        />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-white/[0.08] pt-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="goal-daily-min" className="eyebrow-label text-ink-400 block mb-1">
              Daily Target (min)
            </label>
            <input
              id="goal-daily-min"
              type="number"
              min={5}
              max={720}
              className="input tabular-nums"
              value={dailyInput}
              onChange={(e) => setDailyInput(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="goal-weekly-min" className="eyebrow-label text-ink-400 block mb-1">
              Weekly Target (min)
            </label>
            <input
              id="goal-weekly-min"
              type="number"
              min={15}
              max={5040}
              className="input tabular-nums"
              value={weeklyInput}
              onChange={(e) => setWeeklyInput(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" className="btn-ghost w-full">
          <Save size={15} />
          <span>Update Study Targets</span>
        </button>
      </form>
    </section>
  );
}
