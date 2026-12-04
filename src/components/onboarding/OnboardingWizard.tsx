import { useState } from 'react';
import { ArrowRight, CheckCircle2, Dumbbell, Shield, Target } from 'lucide-react';
import { useStore } from '../../store/useStore';
import type { SiteTheme } from '../../store/types';
import type { ViewId } from '../../lib/navigation';

interface OnboardingWizardProps {
  onComplete: (targetView?: ViewId) => void;
}

const STARTER_THEMES: { id: SiteTheme; label: string; color: string }[] = [
  { id: 'void', label: 'Void', color: '#8b5cf6' },
  { id: 'nexus', label: 'Nexus', color: '#06b6d4' },
  { id: 'forge', label: 'Forge', color: '#f97316' },
  { id: 'titan', label: 'Titan', color: '#eab308' },
];

export function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const { state, updateProfile, updateMainTask } = useStore();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [codename, setCodename] = useState(state.username);

  const handleSaveIdentity = () => {
    const clean = codename.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (clean.length >= 3 && clean !== state.username) {
      updateProfile({ username: clean });
    }
    setStep(2);
  };

  return (
    <div className="sv-panel p-6 sm:p-8 max-w-2xl mx-auto my-4 space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <span className="eyebrow-label text-accent-sec-400">System Calibration · Step {step} of 3</span>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-ink-100">
            Configure Your Operating System
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onComplete()}
          className="btn-ghost !min-h-[40px] px-3.5 text-xs"
        >
          Skip setup
        </button>
      </div>

      {step === 1 && (
        <div className="space-y-5">
          <div>
            <label htmlFor="onb-codename" className="eyebrow-label text-ink-300">
              Hunter Codename
            </label>
            <input
              id="onb-codename"
              className="input mt-1.5"
              value={codename}
              onChange={(e) => setCodename(e.target.value)}
              maxLength={20}
              placeholder="Hunter"
            />
            <p className="mt-1 text-xs text-ink-400">Minimum 3 characters. You can change this later in Profile.</p>
          </div>

          <div className="space-y-2">
            <span className="eyebrow-label text-ink-300 block">Console Theme</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {STARTER_THEMES.map((t) => {
                const active = state.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateProfile({ theme: t.id })}
                    className={`sv-well p-3 flex items-center gap-2.5 text-xs font-semibold transition min-h-[44px] ${
                      active ? 'border-accent-400/60 bg-accent-500/15 text-ink-100' : 'text-ink-300 hover:text-ink-100'
                    }`}
                  >
                    <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="button" onClick={handleSaveIdentity} className="btn-primary text-xs uppercase tracking-wider">
              <span>Next: Daily Priorities</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <p className="text-xs sm:text-sm text-ink-300 leading-relaxed">
            Select which foundational Main Quests should stay active in your daily checklist. You can edit or add custom tasks anytime.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {state.mainTasks.slice(0, 8).map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => updateMainTask(task.id, { enabled: !task.enabled })}
                className={`sv-well px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs transition min-h-[44px] ${
                  task.enabled ? 'border-emerald-500/35 bg-emerald-500/10 text-ink-100' : 'opacity-65 text-ink-400'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <CheckCircle2
                    size={15}
                    className={task.enabled ? 'text-emerald-400 shrink-0' : 'text-ink-500 shrink-0'}
                  />
                  <span className="truncate font-medium">{task.label}</span>
                </span>
                <span className="font-mono text-accent-400 shrink-0">+{task.points} XP</span>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 pt-2">
            <button type="button" onClick={() => setStep(1)} className="btn-ghost text-xs">
              Back
            </button>
            <button type="button" onClick={() => setStep(3)} className="btn-primary text-xs uppercase tracking-wider">
              <span>Next: Launch Module</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <div className="sv-well p-4 flex items-center gap-3.5">
            <Shield size={22} className="text-accent-400 shrink-0" />
            <div className="text-xs text-ink-300 leading-relaxed">
              Calibration ready. Choose where you want to start today—your streak advances as soon as you complete your first quest or logged workout.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button type="button" onClick={() => onComplete('dashboard')} className="btn-primary text-xs">
              <span>Enter Dashboard</span>
            </button>
            <button type="button" onClick={() => onComplete('quests')} className="btn-ghost text-xs">
              <Target size={15} className="text-accent-400" />
              <span>Open Quests</span>
            </button>
            <button type="button" onClick={() => onComplete('workout')} className="btn-ghost text-xs">
              <Dumbbell size={15} className="text-accent-sec-400" />
              <span>Start Training</span>
            </button>
          </div>

          <div className="flex justify-start">
            <button type="button" onClick={() => setStep(2)} className="btn-ghost text-xs">
              Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
