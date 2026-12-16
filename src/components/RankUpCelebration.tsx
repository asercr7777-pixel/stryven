import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Award, Check, Crown, Lock, Sparkles, X } from 'lucide-react';
import { RANKS, type Rank, getRankIndex } from '../data/ranks';
import { getRankTheme } from '../data/rankThemes';
import { RankBadge } from './ui/RankBadge';

type RankUpDetail = { rank: Rank; previousRank: Rank; xp: number };

interface RankUpCelebrationProps {
  xp: number;
  claimedRankIds: string[];
  reducedMotion?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function RankUpCelebration({ xp, claimedRankIds, reducedMotion = false }: RankUpCelebrationProps) {
  const [detail, setDetail] = useState<RankUpDetail | null>(null);
  const [open, setOpen] = useState(false);
  const modalRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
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

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !modalRef.current) return;
      const focusables = Array.from(modalRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
    };
  }, [open]);

  if (!open || !detail) return null;

  const currentIndex = Math.max(0, getRankIndex(detail.rank.id));
  const current = RANKS[currentIndex];
  const prev = detail.previousRank;
  const next = RANKS[currentIndex + 1];
  const rankTheme = getRankTheme(current.id);
  const effectiveXp = Math.max(xp, detail.xp);

  return (
    <div
      className={`rank-up-overlay ${reducedMotion ? 'reduced-motion' : ''}`}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <section
        ref={modalRef}
        className="rank-up-modal text-ink-100"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rank-up-title"
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${rankTheme.primaryHex}, ${rankTheme.highlightHex}, transparent)`,
          }}
        />

        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2 text-xs font-mono tracking-wider" style={{ color: rankTheme.highlightHex }}>
            <Sparkles size={14} />
            <span>{rankTheme.tierCode} · ASCENSION CONFIRMED</span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close rank celebration"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-white/12 bg-ink-950/75 text-ink-300 hover:text-ink-100 hover:border-white/25 transition"
          >
            <X size={17} />
          </button>
        </div>

        <div className="flex flex-col items-center text-center space-y-4 pb-6 border-b border-white/[0.1]">
          <RankBadge rank={current} size="xl" />

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-ink-400">
              <span>{prev.name}</span>
              <ArrowRight size={13} style={{ color: rankTheme.primaryHex }} />
              <span style={{ color: rankTheme.highlightHex }}>{current.name}</span>
            </div>
            <h2
              id="rank-up-title"
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight"
              style={{ color: rankTheme.highlightHex }}
            >
              {current.name}
            </h2>
            <p className="text-sm text-ink-300 max-w-md mx-auto">{current.description}</p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-md border border-white/12 bg-ink-950/85 px-3.5 py-2 font-mono text-xs font-bold tabular-nums">
            <Crown size={14} style={{ color: rankTheme.primaryHex }} />
            <span>{effectiveXp.toLocaleString()} TOTAL XP</span>
          </div>
        </div>

        {/* Unlocked Rewards */}
        <div className="py-5 border-b border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-ink-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Award size={14} style={{ color: rankTheme.primaryHex }} />
              Unlocked Rank Rewards
            </span>
            <span className="text-ink-400">{claimed.has(current.id) ? 'Claimed' : 'Ready in Profile'}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {current.rewards.map((reward) => (
              <div
                key={reward.itemId}
                className="flex items-center justify-between gap-2 rounded-md border border-white/[0.1] bg-ink-950/70 px-3.5 py-2.5 text-xs"
              >
                <span className="font-semibold text-ink-100">{reward.label}</span>
                <span className="font-mono capitalize text-ink-400">{reward.type}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 20-Rank Ladder Track */}
        <div className="py-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-ink-300">
            <span>20-Rank Progression Ladder</span>
            <span className="tabular-nums text-ink-400">
              {currentIndex + 1} / {RANKS.length}
            </span>
          </div>
          <div className="grid grid-cols-10 gap-1.5" aria-label="All 20 Hunter rank milestones">
            {RANKS.map((rank, index) => {
              const isPast = index < currentIndex;
              const isCurrent = index === currentIndex;
              const t = getRankTheme(rank.id);
              return (
                <div
                  key={rank.id}
                  title={`${rank.name} (${rank.xpRequired.toLocaleString()} XP)`}
                  className="h-7 rounded flex items-center justify-center border text-[10px] font-mono transition-colors"
                  style={{
                    borderColor: isCurrent ? t.primaryHex : isPast ? `${t.primaryHex}66` : 'rgba(255,255,255,0.08)',
                    backgroundColor: isCurrent ? `${t.primaryHex}30` : isPast ? `${t.primaryHex}14` : 'rgba(10,12,20,0.6)',
                    color: isCurrent ? t.highlightHex : isPast ? t.primaryHex : 'rgba(148,163,184,0.55)',
                  }}
                >
                  {isPast ? <Check size={11} /> : isCurrent ? index + 1 : <Lock size={10} />}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            {next ? (
              <>
                <span className="text-ink-400">
                  Next Rank: <strong style={{ color: getRankTheme(next.id).highlightHex }}>{next.name}</strong>
                </span>
                <span className="font-mono tabular-nums text-ink-300">
                  {Math.max(0, next.xpRequired - effectiveXp).toLocaleString()} XP remaining
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold" style={{ color: rankTheme.highlightHex }}>
                  Apex Rank Reached
                </span>
                <span className="text-ink-400">Highest tier on the STRYVEN progression ladder.</span>
              </>
            )}
          </div>
        </div>

        <button type="button" className="btn-primary w-full uppercase tracking-wider text-xs font-bold" onClick={() => setOpen(false)}>
          <Crown size={15} />
          <span>Continue Ascension</span>
        </button>
      </section>
    </div>
  );
}
