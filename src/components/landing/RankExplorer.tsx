import { useState } from 'react';
import { Award, ChevronRight } from 'lucide-react';
import { RANKS } from '../../data/ranks';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { RankBadge } from '../ui/RankBadge';

const RANK_BANDS = [
  { id: 'foundation', label: 'Awakening (E – B)', start: 0, end: 5 },
  { id: 'elite', label: 'Elite (A – SS Shadow)', start: 5, end: 10 },
  { id: 'monarch', label: 'Apex (Hunter – Overlord)', start: 10, end: 20 },
] as const;

type BandId = (typeof RANK_BANDS)[number]['id'];

export function RankExplorer() {
  const [band, setBand] = useState<BandId>('foundation');
  const activeBand = RANK_BANDS.find((b) => b.id === band) ?? RANK_BANDS[0];
  const visibleRanks = RANKS.slice(activeBand.start, activeBand.end);
  const [selectedId, setSelectedId] = useState<string>(visibleRanks[0].id);

  const selectedRank =
    visibleRanks.find((r) => r.id === selectedId) ?? visibleRanks[0];

  const handleBandChange = (nextBand: BandId) => {
    setBand(nextBand);
    const meta = RANK_BANDS.find((b) => b.id === nextBand) ?? RANK_BANDS[0];
    setSelectedId(RANKS[meta.start].id);
  };

  return (
    <article className="border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
      <div className="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08]">
        <div>
          <span className="eyebrow-label text-gold-400">Hunter Rank Atlas · 20 Progression Tiers</span>
          <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-ink-100">
            Inspect Every Canonical Rank &amp; Unlock
          </h3>
          <p className="text-xs sm:text-sm text-ink-300 mt-1 max-w-2xl">
            Select a band and inspect individual tiers—each rank grants matching Auras, Titles, Weapons, and Shields upon reaching its XP mark.
          </p>
        </div>

        <SegmentedTabs
          ariaLabel="Hunter rank tiers"
          items={RANK_BANDS.map((b) => ({ id: b.id, label: b.label }))}
          value={band}
          onChange={handleBandChange}
        />
      </div>

      {/* Interactive Split Atlas: Clickable Rank Rail + Selected Rank Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 divide-y divide-white/[0.07] border-b lg:border-b-0 lg:border-r border-white/[0.08] max-h-[420px] overflow-y-auto">
          {visibleRanks.map((r) => {
            const active = selectedRank.id === r.id;
            const globalIndex = RANKS.findIndex((x) => x.id === r.id) + 1;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors min-h-[52px] ${
                  active ? 'bg-accent-500/[0.1] text-ink-100' : 'hover:bg-white/[0.03] text-ink-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs text-ink-500 tabular-nums w-6 shrink-0">
                    {String(globalIndex).padStart(2, '0')}
                  </span>
                  <RankBadge rank={r} size="sm" showRing={false} />
                  <div className="min-w-0">
                    <span className="block font-display text-sm font-bold text-ink-100 truncate">
                      {r.name}
                    </span>
                    <span className="block text-xs text-ink-400 truncate">{r.description}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-xs font-semibold tabular-nums text-accent-sec-400">
                    {r.xpRequired.toLocaleString()} XP
                  </span>
                  <ChevronRight
                    size={15}
                    className={active ? 'text-accent-400' : 'text-ink-500'}
                  />
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-6 bg-ink-950/60">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="eyebrow-label text-gold-400">Selected Tier Specification</span>
              <span className="font-mono text-xs tabular-nums text-ink-300">
                {selectedRank.xpRequired.toLocaleString()} XP Required
              </span>
            </div>

            <div className="flex items-center gap-4 pt-1">
              <RankBadge rank={selectedRank} size="lg" />
              <div className="min-w-0">
                <h4 className="font-display text-2xl font-bold text-ink-100">{selectedRank.name}</h4>
                <p className="text-xs sm:text-sm text-ink-300 mt-1 leading-relaxed">
                  {selectedRank.description}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-white/[0.08] pt-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-200">
              <Award size={15} className="text-gold-400 shrink-0" />
              <span>Tier Reward Unlocks</span>
            </div>
            <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {selectedRank.rewards.map((rw) => (
                <div key={rw.label} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-ink-100">{rw.label}</span>
                  <span className="font-mono uppercase tracking-wider text-accent-sec-400">{rw.type}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
