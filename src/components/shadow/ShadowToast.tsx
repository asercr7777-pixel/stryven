import { Volume2, X } from 'lucide-react';
import type { ShadowAchievementImportance, ShadowReaction } from '../../lib/shadow/types';
import { ShadowCore } from './ShadowCore';

interface ShadowToastProps {
  reaction: ShadowReaction | null;
  reducedMotion?: boolean;
  ttsEnabled?: boolean;
  onSpeak: (reaction: ShadowReaction) => void;
  onOpenPanel: () => void;
  onDismiss: (id: string) => void;
}

const IMPORTANCE_LABEL: Record<ShadowAchievementImportance, string> = {
  small: 'LOGGED',
  regular: 'CONFIRMED',
  significant: 'MILESTONE',
  major: 'MAJOR',
  rank_up: 'RANK UP',
  consistency: 'CONSISTENCY',
};

export function ShadowToast({
  reaction,
  reducedMotion = false,
  ttsEnabled = false,
  onSpeak,
  onOpenPanel,
  onDismiss,
}: ShadowToastProps) {
  if (!reaction) return null;
  const isAr = reaction.language === 'ar';
  const isMajor =
    reaction.importance === 'rank_up' ||
    reaction.importance === 'major' ||
    reaction.importance === 'significant' ||
    reaction.importance === 'consistency';

  return (
    <aside
      role="status"
      aria-live="polite"
      dir={isAr ? 'rtl' : 'ltr'}
      className={`fixed bottom-[5.25rem] right-3 sm:right-5 md:bottom-24 z-[70] w-[calc(100vw-1.5rem)] max-w-sm rounded-xl border bg-[#0A0E1B]/95 p-3.5 shadow-2xl backdrop-blur-md transition ${
        isMajor ? 'border-[#8C5CFF]/60' : 'border-[#3975E8]/40'
      }`}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onOpenPanel}
          className="mt-0.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8C5CFF]"
          aria-label="Open Shadow companion"
        >
          <ShadowCore state={isMajor ? 'celebrating' : 'responding'} size="sm" reducedMotion={reducedMotion} />
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-display text-xs font-bold tracking-[0.14em] text-ink-100">SHADOW</span>
              <span className="font-mono text-[10px] tracking-wider text-accent-400">
                {IMPORTANCE_LABEL[reaction.importance]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(reaction.id)}
              aria-label="Dismiss Shadow reaction"
              className="rounded p-1 text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
            >
              <X size={14} />
            </button>
          </div>

          <p className="text-xs leading-relaxed text-ink-200">{reaction.text}</p>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenPanel}
              className="text-[11px] font-medium text-[#8C5CFF] hover:text-[#B497FF] transition"
            >
              {isAr ? 'فتح Shadow' : 'Open Shadow'}
            </button>
            {ttsEnabled && (
              <button
                type="button"
                onClick={() => onSpeak(reaction)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-300 hover:text-ink-100 transition"
              >
                <Volume2 size={12} />
                <span>{isAr ? 'استمع' : 'Speak'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
