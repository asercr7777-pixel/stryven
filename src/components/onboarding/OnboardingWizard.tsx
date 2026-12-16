import { useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Dumbbell, Shield, Target } from 'lucide-react';
import { useStore } from '../../store/useStore';
import type { ViewId } from '../../lib/navigation';

interface OnboardingWizardProps {
  onComplete: (targetView?: ViewId) => void;
}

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
    <div className="stryven-onboarding sv-monolith max-w-2xl mx-auto my-6 overflow-hidden animate-fade-in">
      <div className="h-[2px] w-full bg-gradient-to-r from-accent-500 via-accent-sec-400 to-transparent" />
      <div className="p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.1]">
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
              <p className="mt-1.5 text-xs text-ink-400">Minimum 3 characters. Editable anytime in Profile or Settings.</p>
            </div>

            <div className="rounded-md border border-[#273252] bg-[#0B1020] p-4 flex items-center gap-3">
              <Shield size={18} className="text-accent-400 shrink-0" />
              <div className="text-xs text-ink-300 leading-relaxed">
                STRYVEN runs in <strong className="text-ink-100">Dark Hunter OS</strong> mode—designed for focus, high contrast, and uninterrupted daily progression.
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
              Select which foundational Main Quests stay active in your daily ledger. You can edit or add custom tasks anytime.
            </p>
            <div className="sv-ledger grid grid-cols-1 sm:grid-cols-2 divide-x divide-y divide-white/[0.08]">
              {state.mainTasks.slice(0, 8).map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => updateMainTask(task.id, { enabled: !task.enabled })}
                  className={`px-3.5 py-3 flex items-center justify-between gap-2 text-left text-xs transition min-h-[46px] ${
                    task.enabled ? 'bg-accent-sec-500/12 text-ink-100' : 'opacity-65 text-ink-400 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <CheckCircle2
                      size={15}
                      className={task.enabled ? 'text-accent-sec-400 shrink-0' : 'text-ink-500 shrink-0'}
                    />
                    <span className="truncate font-medium">{task.label}</span>
                  </span>
                  <span className="font-mono text-accent-400 shrink-0 tabular-nums">+{task.points} XP</span>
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
            <div className="flex items-center gap-3.5 border-y border-white/[0.08] py-4">
              <Shield size={22} className="text-accent-400 shrink-0" />
              <div className="text-xs text-ink-300 leading-relaxed">
                Calibration ready. Launch any core workspace below—your streak advances as soon as you complete a quest, training session, or study focus block.
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <button type="button" onClick={() => onComplete('study')} className="btn-ghost text-xs">
                <BookOpen size={15} className="text-accent-400" />
                <span>Open Study Focus</span>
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
    </div>
  );
}
