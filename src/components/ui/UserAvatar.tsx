import type { Rank } from '../../data/ranks';
import { getRankTheme } from '../../data/rankThemes';
import { sanitizeMediaUrl } from '../../lib/progression';

interface UserAvatarProps {
  avatar: string;
  rank: Rank;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showRankGlow?: boolean;
  frameColor?: string;
}

const sizes = {
  sm: 'h-10 w-10 text-lg',
  md: 'h-14 w-14 text-2xl',
  lg: 'h-24 w-24 text-4xl',
  xl: 'h-28 w-28 text-5xl',
};

export function UserAvatar({
  avatar,
  rank,
  size = 'md',
  className = '',
  showRankGlow = true,
  frameColor,
}: UserAvatarProps) {
  const safeImageUrl = sanitizeMediaUrl(avatar, 'image');
  const trimmed = avatar?.trim() ?? '';
  const looksLikeUrl = /^(?:https?:|data:|blob:|javascript:)/i.test(trimmed);
  const emblem = (!looksLikeUrl && trimmed) || rank.emoji || '◈';
  const rankTheme = getRankTheme(rank.id);
  const borderColor = frameColor || `${rankTheme.primaryHex}99`;
  const glowColor = frameColor || rankTheme.glowRgba;

  if (safeImageUrl) {
    return (
      <div className={`relative shrink-0 ${sizes[size]} ${className}`}>
        <div
          className="relative h-full w-full overflow-hidden rounded-lg border-2 bg-ink-950"
          style={{
            borderColor,
            boxShadow: showRankGlow ? `0 0 20px ${glowColor}` : undefined,
          }}
        >
          <img src={safeImageUrl} alt="Hunter portrait" className="h-full w-full object-cover" loading="lazy" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 ${sizes[size]} rounded-lg border-2 bg-gradient-to-br from-ink-800 to-ink-950 flex items-center justify-center ${className}`}
      style={{
        borderColor,
        boxShadow: showRankGlow ? `0 0 20px ${glowColor}` : undefined,
      }}
    >
      <span role="img" aria-label="Hunter emblem" className="select-none leading-none text-ink-100">
        {emblem}
      </span>
    </div>
  );
}
