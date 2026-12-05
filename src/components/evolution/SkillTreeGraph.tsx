import { CheckCircle2, Lock } from 'lucide-react';
import { SKILL_BRANCHES, SKILL_NODES, type SkillNode } from '../../data/skillTree';
import { evaluateRequirement, type ProgressionSnapshot } from '../../lib/progression';
import { ProgressBar } from '../ui/ProgressBar';

interface SkillTreeGraphProps {
  snapshot: ProgressionSnapshot;
  selectedNode: SkillNode;
  onSelectNode: (node: SkillNode) => void;
  unlockedCount: number;
}

export function SkillTreeGraph({
  snapshot,
  selectedNode,
  onSelectNode,
  unlockedCount,
}: SkillTreeGraphProps) {
  const activeEval = evaluateRequirement(selectedNode.requirement, snapshot);

  return (
    <div className="space-y-6">
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow-label text-accent-400">Progression Architecture</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Skill Tree</h2>
          <p className="text-xs text-ink-400 mt-0.5">
            Skills unlock automatically once verified training, quest, streak, and XP milestones are reached.
          </p>
        </div>
        <div className="border border-white/[0.12] rounded-md bg-ink-950/75 px-4 py-2 text-xs font-mono tabular-nums">
          <strong className="text-ink-100">{unlockedCount}</strong> / {SKILL_NODES.length} Unlocked
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 border border-white/[0.1] rounded-md bg-elevated1/65 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 divide-white/[0.08] overflow-hidden">
          {SKILL_BRANCHES.map((branch, bIdx) => {
            const nodes = SKILL_NODES.filter((n) => n.branch === branch.id).sort((a, b) => a.tier - b.tier);
            return (
              <div
                key={branch.id}
                className={`p-5 space-y-4 border-white/[0.08] ${
                  bIdx % 2 === 0 ? 'md:border-r' : ''
                } ${bIdx < 2 ? 'md:border-b' : ''}`}
              >
                <div className="border-b border-white/[0.08] pb-3">
                  <h3 className="font-display text-base font-bold text-ink-100" style={{ color: branch.accent }}>
                    {branch.name}
                  </h3>
                  <p className="text-xs text-ink-400 mt-0.5">{branch.subtitle}</p>
                </div>

                <div className="relative pl-5 space-y-3">
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1.5 top-4 bottom-4 w-3 h-[calc(100%-2rem)]"
                    viewBox="0 0 12 100"
                    preserveAspectRatio="none"
                  >
                    <line
                      x1="6"
                      y1="0"
                      x2="6"
                      y2="100"
                      stroke={branch.accent}
                      strokeOpacity="0.38"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                  </svg>

                  {nodes.map((node) => {
                    const ev = evaluateRequirement(node.requirement, snapshot);
                    const isSelected = selectedNode.id === node.id;
                    return (
                      <div key={node.id} className="relative">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[18px] top-6 h-2.5 w-2.5 rounded-full border"
                          style={{
                            borderColor: ev.unlocked ? '#34d399' : branch.accent,
                            backgroundColor: ev.unlocked ? '#34d399' : 'rgb(var(--bg-canvas))',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => onSelectNode(node)}
                          className={`w-full text-left rounded-md border p-3 transition min-h-[60px] ${
                            isSelected
                              ? 'border-accent-400 bg-accent-500/15'
                              : ev.unlocked
                                ? 'border-emerald-500/35 bg-emerald-500/10 hover:border-emerald-400/60'
                                : 'border-white/[0.1] bg-ink-950/65 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {ev.unlocked ? (
                                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                              ) : (
                                <Lock size={15} className="text-ink-500 shrink-0" />
                              )}
                              <span className="text-sm font-semibold text-ink-100 truncate">{node.name}</span>
                            </div>
                            <span className="font-mono text-xs tabular-nums text-ink-400 shrink-0">
                              T{node.tier} · {ev.pct}%
                            </span>
                          </div>
                          <ProgressBar value={ev.pct} compact tone={ev.unlocked ? 'emerald' : 'accent'} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Sticky Node Inspector */}
        <aside className="xl:col-span-4 sv-monolith p-6 space-y-5 xl:sticky xl:top-20">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
            <span className="eyebrow-label text-accent-sec-400">Tier {selectedNode.tier} Node</span>
            <span
              className={`font-mono text-xs font-bold uppercase ${
                activeEval.unlocked ? 'text-emerald-400' : 'text-ink-400'
              }`}
            >
              {activeEval.unlocked ? 'Unlocked' : 'Locked'}
            </span>
          </div>
          <div>
            <h3 className="font-display text-xl font-bold text-ink-100">{selectedNode.name}</h3>
            <p className="mt-1.5 text-sm text-ink-300 leading-relaxed">{selectedNode.description}</p>
          </div>
          <div className="border-y border-white/[0.08] py-3.5 text-xs text-ink-200">
            <span className="eyebrow-label block text-accent-400 mb-1">Verified Status</span>
            {selectedNode.benefit}
          </div>
          <div className="space-y-3">
            <span className="eyebrow-label block">Unlock Thresholds</span>
            {activeEval.checks.map((c) => (
              <ProgressBar
                key={c.label}
                value={c.current}
                max={c.target}
                compact
                tone={c.met ? 'emerald' : 'accent'}
                label={c.label}
                valueText={`${c.current.toLocaleString()} / ${c.target.toLocaleString()}`}
              />
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
