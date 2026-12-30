import { useId } from 'react';
import type { ShadowPresenceState } from '../../lib/shadow/types';

interface ShadowCoreProps {
  state?: ShadowPresenceState;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  reducedMotion?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 22,
  sm: 32,
  md: 42,
  lg: 68,
} as const;

const STATE_LABEL: Record<ShadowPresenceState, string> = {
  idle: 'Shadow idle',
  thinking: 'Shadow thinking',
  analyzing: 'Shadow analyzing',
  responding: 'Shadow responding',
  speaking: 'Shadow speaking',
  coaching: 'Shadow coaching',
  celebrating: 'Shadow celebrating milestone',
  offline: 'Shadow offline mode',
  error: 'Shadow attention needed',
};

/**
 * Anonymous abstract digital identity for SHADOW.
 * Strictly non-human geometric energy core rendered via lightweight SVG.
 * Uses only Dark Hunter OS royal purple (#8C5CFF) and electric blue (#3975E8).
 */
export function ShadowCore({
  state = 'idle',
  size = 'sm',
  reducedMotion = false,
  className = '',
}: ShadowCoreProps) {
  const px = SIZE_MAP[size];
  const uid = useId().replace(/:/g, '');
  const gradientId = `shadow-core-glow-${uid}`;
  const activeColor =
    state === 'offline'
      ? '#64748B'
      : state === 'error'
        ? '#F43F5E'
        : state === 'celebrating'
          ? '#A855F7'
          : state === 'speaking' || state === 'responding'
            ? '#3975E8'
            : '#8C5CFF';

  const secondaryColor = state === 'offline' ? '#475569' : state === 'error' ? '#FB7185' : '#3975E8';
  const showWave = state === 'speaking' || state === 'responding' || state === 'thinking';
  const animSpin = !reducedMotion && (state === 'thinking' || state === 'analyzing' || state === 'celebrating');
  const animPulse = !reducedMotion && state !== 'offline' && state !== 'idle';

  return (
    <span
      className={`shadow-core relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ width: px, height: px }}
      role="img"
      aria-label={STATE_LABEL[state]}
      data-shadow-state={state}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="block overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradientId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={activeColor} stopOpacity={state === 'celebrating' ? '0.62' : '0.42'} />
            <stop offset="65%" stopColor={secondaryColor} stopOpacity="0.14" />
            <stop offset="100%" stopColor="#05060B" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ambient energy field */}
        <circle cx="32" cy="32" r="30" fill={`url(#${gradientId})`} />

        {/* Outer segmented orbital ring */}
        <g
          className={animSpin ? 'shadow-core-orbit' : undefined}
          style={{ transformOrigin: '32px 32px' }}
        >
          <circle
            cx="32"
            cy="32"
            r="24"
            stroke={activeColor}
            strokeOpacity="0.55"
            strokeWidth="1.5"
            strokeDasharray="16 8 6 8"
          />
          <circle cx="32" cy="8" r="2.2" fill={secondaryColor} />
          <circle cx="32" cy="56" r="1.8" fill={activeColor} />
        </g>

        {/* Inner faceted diamond sigil */}
        <path
          d="M32 13L47 32L32 51L17 32L32 13Z"
          fill="#0B0F1A"
          fillOpacity="0.92"
          stroke={activeColor}
          strokeWidth="1.6"
          className={animPulse ? 'shadow-core-pulse' : undefined}
          style={{ transformOrigin: '32px 32px' }}
        />

        {/* Secondary geometric chevron */}
        <path
          d="M32 20L40 32L32 44L24 32L32 20Z"
          stroke={secondaryColor}
          strokeOpacity="0.72"
          strokeWidth="1.2"
        />

        {/* Center core or minimal reactive waveform */}
        {showWave ? (
          <g className={reducedMotion ? undefined : 'shadow-core-wave'}>
            <rect x="25.5" y="28" width="2.4" height="8" rx="1.2" fill={secondaryColor} />
            <rect x="30.8" y="24" width="2.4" height="16" rx="1.2" fill="#E9E5FF" />
            <rect x="36.1" y="29" width="2.4" height="6" rx="1.2" fill={activeColor} />
          </g>
        ) : (
          <circle cx="32" cy="32" r={state === 'celebrating' ? '4.8' : '3.6'} fill={state === 'offline' ? '#94A3B8' : '#E9E5FF'} />
        )}
      </svg>
    </span>
  );
}
