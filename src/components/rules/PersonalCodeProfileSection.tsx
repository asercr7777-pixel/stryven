import { ArrowRight, BookMarked } from 'lucide-react';
import { useRules } from '../../hooks/useRules';
import { RulesIcon } from './RulesIcon';

interface PersonalCodeProfileSectionProps {
  onOpenRules?: () => void;
}

export function PersonalCodeProfileSection({ onOpenRules }: PersonalCodeProfileSectionProps) {
  const { summary, loading } = useRules();
  const maxPoints = Math.max(1, ...summary.elements.map((e) => e.points));

  return (
    <section className="sv-panel overflow-hidden" aria-label="Personal Code Progression">
      <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08]">
        <div>
          <p className="eyebrow-label text-accent-400">Personal Code · Independent from XP</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">PERSONAL CODE PROGRESSION</h2>
          <p className="text-xs text-ink-400 mt-0.5">
            Lifetime points accumulated across your seven self-defined elements in THE RULES.
          </p>
        </div>
        {onOpenRules && (
          <button type="button" onClick={onOpenRules} className="btn-ghost text-xs whitespace-nowrap">
            <BookMarked size={14} />
            <span>Open THE RULES</span>
            <ArrowRight size={14} className="rtl:rotate-180" />
          </button>
        )}
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-b border-white/[0.08] bg-ink-950/60">
        <div className="px-5 py-4">
          <span className="eyebrow-label block">Total Personal Points</span>
          <strong className="mt-1 block font-display text-2xl font-bold text-ink-100 tabular-nums">
            {summary.totalPoints.toLocaleString()}
          </strong>
        </div>
        <div className="px-5 py-4">
          <span className="eyebrow-label block">Total Rules Created</span>
          <strong className="mt-1 block font-display text-2xl font-bold text-ink-100 tabular-nums">
            {summary.totalRules.toLocaleString()}
          </strong>
        </div>
        <div className="px-5 py-4">
          <span className="eyebrow-label block">Total Completions</span>
          <strong className="mt-1 block font-display text-2xl font-bold text-ink-100 tabular-nums">
            {summary.totalCompletions.toLocaleString()}
          </strong>
        </div>
      </div>

      {/* Seven Elements grid */}
      <div className="p-5 sm:p-6">
        {loading && summary.elements.length === 0 ? (
          <p className="text-xs text-ink-400">Loading personal elements…</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {summary.elements.map((item) => {
              const barWidth = item.points > 0 ? Math.max(4, Math.round((item.points / maxPoints) * 100)) : 0;
              return (
                <div
                  key={item.element.id}
                  className="border border-white/[0.09] rounded-[4px] bg-ink-950/55 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border"
                        style={{
                          color: item.element.accentColor,
                          borderColor: `${item.element.accentColor}45`,
                          backgroundColor: `${item.element.accentColor}16`,
                        }}
                      >
                        <RulesIcon icon={item.element.icon} size={16} />
                      </span>
                      <div className="min-w-0">
                        <span className="block font-mono text-xs text-ink-400">0{item.element.slot}</span>
                        <span className="block text-xs font-bold text-ink-100 truncate">
                          {item.element.name}
                        </span>
                      </div>
                    </div>
                    <strong className="font-mono text-lg font-bold tabular-nums text-ink-100 shrink-0">
                      {item.points}
                    </strong>
                  </div>

                  <div className="h-1.5 w-full rounded-sm bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-sm transition-all duration-300"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: item.element.accentColor,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-ink-400 tabular-nums">
                    <span>{item.ruleCount} {item.ruleCount === 1 ? 'rule' : 'rules'}</span>
                    <span>{item.sharePercent}% share</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
