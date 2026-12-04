import { useState } from 'react';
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

  return (
    <article className="sv-panel p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="eyebrow-label text-gold-400">Hunter Ranks · 20 Progression Tiers</span>
          <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-ink-100">
            Canonical Rank Names &amp; XP Thresholds
          </h3>
          <p className="text-xs sm:text-sm text-ink-300 mt-1 max-w-2xl">
            Every tier unlocks matching Auras, Titles, Weapons, and Shields as your verified XP crosses each threshold.
          </p>
        </div>

        <SegmentedTabs
          ariaLabel="Hunter rank tiers"
          items={RANK_BANDS.map((b) => ({ id: b.id, label: b.label }))}
          value={band}
          onChange={setBand}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {visibleRanks.map((r) => (
          <div key={r.id} className="sv-well p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <RankBadge rank={r} size="sm" showRing={false} />
              <span className="font-mono text-xs font-semibold tabular-nums text-ink-200">
                {r.xpRequired.toLocaleString()} XP
              </span>
            </div>
            <div>
              <h4 className="font-display text-sm font-bold text-ink-100">{r.name}</h4>
              <p className="mt-1 text-xs text-ink-400 leading-snug">{r.description}</p>
            </div>
            <p className="text-xs font-mono text-accent-sec-400 truncate pt-2 sv-divider">
              Unlocks: {r.rewards.map((rw) => rw.label).join(' · ')}
            </p>
          </div>
        ))}
      </div>
    </article>
  );
}
