import type { LucideIcon } from 'lucide-react';
import {
  Aperture,
  Axe,
  Castle,
  Crosshair,
  Crown,
  Diamond,
  Flame,
  Gem,
  Infinity as InfinityIcon,
  Moon,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Wand2,
  Zap,
} from 'lucide-react';
import type { Rank } from '../../data/ranks';
import { getRankTheme } from '../../data/rankThemes';
import { getAuraById, resolveDarkHunterAuraColor } from '../../data/collections';

interface RankBadgeProps {
  rank: Rank;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  auraColor?: string;
  showRing?: boolean;
  compact?: boolean;
}

const RANK_ICONS: Record<string, LucideIcon> = {
  E: Shield,
  F: Target,
  D: Diamond,
  C: Sparkles,
  B: Gem,
  A: Trophy,
  S: Swords,
  SS: Zap,
  SS_DARK: Moon,
  SS_SHADOW_DARK: Aperture,
  SHADOW_HUNTER: Crosshair,
  SHADOW_MONARCH: Crown,
  ELITE_SLAYER: Axe,
  NIGHTMARE_BRINGER: Wand2,
  DOOM_BRINGER: Flame,
  EXECUTIONER: Skull,
  MYTHIC_ONE: Sparkles,
  IMMORTAL_WARRIOR: InfinityIcon,
  SHADOW_KING: Crown,
  SYSTEM_OVERLORD: Castle,
};

function TieredFrameSvg({ rank }: { rank: Rank }) {
  const theme = getRankTheme(rank.id);
  const strokeMain = theme.primaryHex;
  const strokeAccent = theme.secondaryHex;

  if (theme.frameVariant === 'bevel-steel') {
    return (
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <polygon
          points="50,6 90,28 90,72 50,94 10,72 10,28"
          fill="none"
          stroke={strokeMain}
          strokeOpacity="0.48"
          strokeWidth="2.5"
        />
        <polygon
          points="50,15 82,33 82,67 50,85 18,67 18,33"
          fill="none"
          stroke={strokeAccent}
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />
      </svg>
    );
  }

  if (theme.frameVariant === 'chevron-hex') {
    return (
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <polygon
          points="50,4 92,26 86,74 50,96 14,74 8,26"
          fill="none"
          stroke={strokeMain}
          strokeOpacity="0.62"
          strokeWidth="2.5"
        />
        <path
          d="M22,18 L50,6 L78,18 M22,82 L50,94 L78,82"
          fill="none"
          stroke={strokeAccent}
          strokeOpacity="0.85"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (theme.frameVariant === 'winged-crest') {
    return (
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <polygon
          points="50,5 86,20 94,50 86,80 50,95 14,80 6,50 14,20"
          fill="none"
          stroke={strokeMain}
          strokeOpacity="0.72"
          strokeWidth="2.4"
        />
        <path
          d="M6,38 L20,24 M94,38 L80,24 M6,62 L20,76 M94,62 L80,76"
          fill="none"
          stroke={strokeAccent}
          strokeOpacity="0.88"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (theme.frameVariant === 'shadow-crown') {
    return (
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <circle cx="50" cy="50" r="44" fill="none" stroke={strokeAccent} strokeOpacity="0.42" strokeWidth="1.6" strokeDasharray="6 4" />
        <polygon
          points="50,3 64,18 88,18 82,40 97,50 82,60 88,82 64,82 50,97 36,82 12,82 18,60 3,50 18,40 12,18 36,18"
          fill="none"
          stroke={strokeMain}
          strokeOpacity="0.78"
          strokeWidth="2.2"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="none" stroke={strokeMain} strokeOpacity="0.52" strokeWidth="1.8" />
      <circle cx="50" cy="50" r="40" fill="none" stroke={strokeAccent} strokeOpacity="0.65" strokeWidth="1.4" strokeDasharray="10 4 2 4" />
      <path
        d="M50,2 L54,12 L50,18 L46,12 Z M50,98 L54,88 L50,82 L46,88 Z M2,50 L12,46 L18,50 L12,54 Z M98,50 L88,46 L82,50 L88,54 Z"
        fill={theme.highlightHex}
        fillOpacity="0.9"
      />
    </svg>
  );
}

export function RankBadge({ rank, size = 'md', auraColor, showRing = true, compact = false }: RankBadgeProps) {
  const actualSize = compact ? 'sm' : size;
  const sizes = { sm: 'w-10 h-10', md: 'w-14 h-14', lg: 'w-20 h-20', xl: 'w-28 h-28' };
  const iconSizes = { sm: 16, md: 22, lg: 30, xl: 40 };
  const Icon = RANK_ICONS[rank.id] ?? Sparkles;
  const theme = getRankTheme(rank.id);
  const accent = resolveDarkHunterAuraColor(auraColor) || theme.primaryHex;

  return (
    <div
      className={`rank-badge relative ${sizes[actualSize]} shrink-0 flex items-center justify-center`}
      data-rank-tier={theme.tierGroup}
    >
      {showRing && <TieredFrameSvg rank={rank} />}
      <div
        className="relative flex items-center justify-center rounded-[28%] border transition-colors"
        style={{
          width: actualSize === 'sm' ? '68%' : '68%',
          height: actualSize === 'sm' ? '68%' : '68%',
          background: `radial-gradient(circle at 30% 25%, ${theme.primaryHex}34, rgb(var(--ink-950)) 78%)`,
          borderColor: `${accent}88`,
          boxShadow: `inset 0 0 12px ${theme.primaryHex}28, 0 0 18px ${theme.glowRgba}`,
        }}
      >
        <Icon size={iconSizes[actualSize]} strokeWidth={1.9} style={{ color: theme.highlightHex }} />
      </div>
    </div>
  );
}

interface AuraPreviewProps {
  auraId: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export function AuraPreview({ auraId, size = 'md' }: AuraPreviewProps) {
  const aura = auraId ? getAuraById(auraId) : null;
  const sizes = { sm: 'w-10 h-10', md: 'w-14 h-14', lg: 'w-20 h-20' };

  if (!aura) {
    return (
      <div className={`${sizes[size]} rounded-lg bg-ink-900 border border-white/10 flex items-center justify-center text-ink-400 text-xs font-mono`}>
        —
      </div>
    );
  }

  const displayColor = aura.displayColor;
  return (
    <div className={`relative ${sizes[size]} flex items-center justify-center`}>
      <div
        className={`relative ${sizes[size]} rounded-full border-2 flex items-center justify-center`}
        style={{
          borderColor: displayColor,
          background: `radial-gradient(circle at 50% 50%, ${displayColor}36, transparent 72%)`,
          boxShadow: `0 0 ${Math.max(10, Math.round(aura.intensity / 3))}px ${displayColor}55`,
        }}
      >
        <div
          className="w-1/2 h-1/2 rounded-full"
          style={{ background: `radial-gradient(circle, ${displayColor}, transparent 75%)` }}
        />
      </div>
    </div>
  );
}
