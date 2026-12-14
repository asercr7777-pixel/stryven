import { useEffect, useMemo, useState } from 'react';
import { Award, Check, ChevronRight, Crown, Lock, Sparkles, X } from 'lucide-react';
import { RANKS, type Rank, getRankIndex } from '../data/ranks';

type RankUpDetail = { rank: Rank; previousRank: Rank; xp: number };

interface RankUpCelebrationProps {
  xp: number;
  claimedRankIds: string[];
  reducedMotion?: boolean;
}

export function RankUpCelebration({ xp, claimedRankIds, reducedMotion = false }: RankUpCelebrationProps) {
  const [detail, setDetail] = useState<RankUpDetail | null>(null);
  const [open, setOpen] = useState(false);
  const claimed = useMemo(() => new Set(claimedRankIds), [claimedRankIds]);

  useEffect(() => {
    const onRankUp = (event: Event) => {
      const next = (event as CustomEvent<RankUpDetail>).detail;
      if (!next?.rank?.id || !next?.previousRank?.id) return;
      setDetail(next);
      setOpen(true);
    };
    window.addEventListener('stryven:rank-up', onRankUp);
    return () => window.removeEventListener('stryven:rank-up', onRankUp);
  }, []);

  if (!open || !detail) return null;
  const currentIndex = getRankIndex(detail.rank.id);
  const current = RANKS[currentIndex];
  const next = RANKS[currentIndex + 1];
  const rankUnlockedRewards = current.rewards;

  return (
    <div className={`rank-up-overlay ${reducedMotion ? "reduced-motion" : ""}`} role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) setOpen(false);
    }}>
      <section className="rank-up-modal" style={{ "--rank-accent": detail.rank.color } as React.CSSProperties} role="dialog" aria-modal="true" aria-labelledby="rank-up-title">
        <button type="button" className="rank-up-close" onClick={() => setOpen(false)} aria-label="Close rank celebration"><X size={18} /></button>
        <div className="rank-up-kicker"><Sparkles size={15} /> HUNTER ASCENSION CONFIRMED</div>
        <div className="rank-up-emblem" style={{ '--rank-accent': current.color } as React.CSSProperties}>
          <span>{current.emoji}</span>
          <i />
        </div>
        <p className="rank-up-overline">NEW RANK UNLOCKED</p>
        <h2 id="rank-up-title" style={{ color: current.color }}>{current.name}</h2>
        <p className="rank-up-description">{current.description}</p>
        <div className="rank-up-xp"><Crown size={15} /> {detail.xp.toLocaleString()} TOTAL XP</div>

        <div className="rank-up-rewards">
          <div className="rank-up-section-title"><Award size={15} /> RANK REWARDS</div>
          <div className="rank-up-reward-grid">
            {rankUnlockedRewards.map((reward) => (
              <div className="rank-up-reward" key={reward.itemId}>
                <Sparkles size={15} style={{ color: current.color }} />
                <span>{reward.label}</span>
                <small>{claimed.has(current.id) ? 'CLAIMED' : 'READY TO CLAIM'}</small>
              </div>
            ))}
          </div>
          {!claimed.has(current.id) && <p className="rank-up-claim-note">Your rewards are unlocked. Claim them in Hunter Profile → Rank Rewards.</p>}
        </div>

        <div className="rank-up-roadmap">
          <div className="rank-up-section-title"><ChevronRight size={15} /> HUNTER RANK ROADMAP <span>{currentIndex + 1}/{RANKS.length}</span></div>
          <div className="rank-up-track">
            {RANKS.map((rank, index) => {
              const isPast = index < currentIndex;
              const isCurrent = index === currentIndex;
              return (
                <div key={rank.id} className={`rank-up-node ${isPast ? 'is-past' : ''} ${isCurrent ? 'is-current' : ''}`} title={rank.name}>
                  <span style={{ '--rank-accent': rank.color } as React.CSSProperties}>{isPast ? <Check size={12} /> : isCurrent ? rank.emoji : <Lock size={10} />}</span>
                  <small>{rank.name}</small>
                </div>
              );
            })}
          </div>
          <div className="rank-up-next">
            {next ? <><span>NEXT DESTINATION</span><strong style={{ color: next.color }}>{next.name}</strong><small>{Math.max(0, next.xpRequired - xp).toLocaleString()} XP remaining</small></> : <><span>FINAL ASCENSION</span><strong style={{ color: current.color }}>MAX RANK ACHIEVED</strong><small>You reached the top of the STRYVEN rank ladder.</small></>}
          </div>
        </div>

        <button type="button" className="rank-up-continue" onClick={() => setOpen(false)}>
          <Crown size={16} /> CONTINUE ASCENSION
        </button>
      </section>
    </div>
  );
}
