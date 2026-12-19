import { useCallback, useMemo, type KeyboardEvent } from 'react';
import { type PersonalElementStats } from '../../lib/rules';
import { RulesIcon } from './RulesIcon';

interface PersonalCodeWheelProps {
  elements: PersonalElementStats[];
  selectedElementId: string | null;
  onSelectElement: (elementId: string) => void;
  totalPoints: number;
  totalRules: number;
  totalCompletions: number;
}

const VIEW_SIZE = 760;
const CENTER = VIEW_SIZE / 2; // 380
const ORBIT_RADIUS = 258; // exact radial orbit for all 7 elements
const CORE_OUTER_RADIUS = 138;
const NODE_ARC_RADIUS = 44;
const NODE_ARC_CIRCUMFERENCE = 2 * Math.PI * NODE_ARC_RADIUS;
const TICK_COUNT = 70; // divisible by 7 for sacred symmetry (10 ticks per element sector!)

export function getElementAngleDegrees(index: number, total = 7): number {
  return -90 + (index * 360) / total;
}

export function polarPoint(cx: number, cy: number, radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

export function PersonalCodeWheel({
  elements,
  selectedElementId,
  onSelectElement,
  totalPoints,
  totalRules,
  totalCompletions,
}: PersonalCodeWheelProps) {
  const nodes = useMemo(() => {
    return elements.slice(0, 7).map((stat, idx) => {
      const angleDeg = getElementAngleDegrees(idx, 7);
      const pos = polarPoint(CENTER, CENTER, ORBIT_RADIUS, angleDeg);
      const beamStart = polarPoint(CENTER, CENTER, CORE_OUTER_RADIUS + 4, angleDeg);
      const beamEnd = polarPoint(CENTER, CENTER, ORBIT_RADIUS - NODE_ARC_RADIUS - 4, angleDeg);
      const reticle = polarPoint(CENTER, CENTER, (CORE_OUTER_RADIUS + ORBIT_RADIUS - NODE_ARC_RADIUS) / 2, angleDeg);
      const sectorEnd = polarPoint(CENTER, CENTER, 342, angleDeg + 360 / 14);
      const sectorInner = polarPoint(CENTER, CENTER, CORE_OUTER_RADIUS + 18, angleDeg + 360 / 14);
      const progressRatio = totalPoints > 0 ? Math.min(1, stat.points / totalPoints) : 0;
      const strokeDashoffset = NODE_ARC_CIRCUMFERENCE * (1 - progressRatio);
      const isSelected = stat.element.id === selectedElementId;
      return {
        stat,
        idx,
        angleDeg,
        pos,
        beamStart,
        beamEnd,
        reticle,
        sectorEnd,
        sectorInner,
        xPct: (pos.x / VIEW_SIZE) * 100,
        yPct: (pos.y / VIEW_SIZE) * 100,
        progressRatio,
        strokeDashoffset,
        isSelected,
      };
    });
  }, [elements, selectedElementId, totalPoints]);

  const activeNode = nodes.find((n) => n.isSelected) ?? nodes[0];
  const activeColor = activeNode?.stat.element.accentColor ?? '#8956E8';

  // Core circumference segments proportionally reflecting all 7 elements
  const coreArcSegments = useMemo(() => {
    const r = CORE_OUTER_RADIUS - 7;
    const circ = 2 * Math.PI * r;
    const gap = 5;
    if (totalPoints <= 0) return [];
    let cursor = 0;
    return nodes
      .filter((n) => n.stat.points > 0)
      .map((n) => {
        const rawLen = (n.stat.points / totalPoints) * circ;
        const len = Math.max(4, rawLen - gap);
        const seg = {
          id: n.stat.element.id,
          color: n.stat.element.accentColor,
          dasharray: `${len} ${circ - len}`,
          dashoffset: -cursor,
          r,
        };
        cursor += rawLen;
        return seg;
      });
  }, [nodes, totalPoints]);

  const ticks = useMemo(() => {
    return Array.from({ length: TICK_COUNT }, (_, i) => {
      const deg = -90 + (i * 360) / TICK_COUNT;
      const isMajor = i % 10 === 0;
      const isMid = i % 5 === 0 && !isMajor;
      const rOuter = 342;
      const rInner = isMajor ? 324 : isMid ? 330 : 335;
      const p1 = polarPoint(CENTER, CENTER, rInner, deg);
      const p2 = polarPoint(CENTER, CENTER, rOuter, deg);
      return { i, p1, p2, isMajor, isMid };
    });
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
      if (nodes.length === 0) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        const next = nodes[(currentIdx + 1) % nodes.length];
        onSelectElement(next.stat.element.id);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        const prev = nodes[(currentIdx - 1 + nodes.length) % nodes.length];
        onSelectElement(prev.stat.element.id);
      }
    },
    [nodes, onSelectElement],
  );

  return (
    <div className="rules-wheel-stage">
      {/* Subtle atmospheric radial depth behind wheel — restrained, never neon soup */}
      <div
        className="rules-wheel-ambient"
        style={{ '--rc-wheel-active': activeColor } as React.CSSProperties}
        aria-hidden="true"
      />

      <div
        className="rules-wheel-frame relative mx-auto w-full max-w-[360px] sm:max-w-[600px] lg:max-w-[680px] aspect-square select-none"
        role="group"
        aria-label="The Personal Code seven-element radial wheel"
      >
        {/* Precision SVG Orbital Architecture */}
        <svg
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
          className="absolute inset-0 h-full w-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="rc-core-vignette" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={activeColor} stopOpacity="0.18" />
              <stop offset="55%" stopColor="#14101F" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#07060B" stopOpacity="0" />
            </radialGradient>
            <filter id="rc-beam-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Deep subtle chamber glow */}
          <circle cx={CENTER} cy={CENTER} r="365" fill="url(#rc-core-vignette)" />

          {/* Outer technical calibration rings */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r="348"
            fill="none"
            stroke="rgba(201,183,242,0.11)"
            strokeWidth="1"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r="342"
            fill="none"
            stroke="rgba(201,183,242,0.06)"
            strokeWidth="1"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={ORBIT_RADIUS}
            fill="none"
            stroke="rgba(201,183,242,0.16)"
            strokeWidth="1.2"
            strokeDasharray="6 8"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r="204"
            fill="none"
            stroke="rgba(201,183,242,0.07)"
            strokeWidth="1"
          />

          {/* 70 symmetric calibration ticks (10 per element sector) */}
          {ticks.map((t) => (
            <line
              key={t.i}
              x1={t.p1.x}
              y1={t.p1.y}
              x2={t.p2.x}
              y2={t.p2.y}
              stroke={
                t.isMajor
                  ? 'rgba(201,183,242,0.42)'
                  : t.isMid
                    ? 'rgba(201,183,242,0.2)'
                    : 'rgba(201,183,242,0.09)'
              }
              strokeWidth={t.isMajor ? 1.5 : 1}
            />
          ))}

          {/* 7 subtle radial sector boundaries */}
          {nodes.map((n) => (
            <line
              key={`sec-${n.stat.element.id}`}
              x1={n.sectorInner.x}
              y1={n.sectorInner.y}
              x2={n.sectorEnd.x}
              y2={n.sectorEnd.y}
              stroke="rgba(201,183,242,0.07)"
              strokeWidth="1"
            />
          ))}

          {/* Connection beams between central core and all 7 nodes */}
          {nodes.map((n) => {
            const color = n.stat.element.accentColor;
            return (
              <g key={`beam-${n.stat.element.id}`}>
                <line
                  x1={n.beamStart.x}
                  y1={n.beamStart.y}
                  x2={n.beamEnd.x}
                  y2={n.beamEnd.y}
                  stroke={n.isSelected ? color : 'rgba(201,183,242,0.16)'}
                  strokeOpacity={n.isSelected ? 0.95 : 1}
                  strokeWidth={n.isSelected ? 2.5 : 1.15}
                  filter={n.isSelected ? 'url(#rc-beam-glow)' : undefined}
                  style={{ transition: 'stroke 240ms ease, stroke-width 240ms ease' }}
                />
                {n.isSelected && (
                  <rect
                    x={n.reticle.x - 4.5}
                    y={n.reticle.y - 4.5}
                    width="9"
                    height="9"
                    fill={color}
                    transform={`rotate(45 ${n.reticle.x} ${n.reticle.y})`}
                    filter="url(#rc-beam-glow)"
                  />
                )}
              </g>
            );
          })}

          {/* Central core bezel rings */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={CORE_OUTER_RADIUS + 4}
            fill="none"
            stroke="rgba(201,183,242,0.22)"
            strokeWidth="1.2"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={CORE_OUTER_RADIUS - 7}
            fill="none"
            stroke="rgba(201,183,242,0.08)"
            strokeWidth="4.5"
          />
          {/* Proportional element contribution segments on core ring */}
          {coreArcSegments.map((seg) => (
            <circle
              key={`seg-${seg.id}`}
              cx={CENTER}
              cy={CENTER}
              r={seg.r}
              fill="none"
              stroke={seg.color}
              strokeWidth="4.5"
              strokeLinecap="butt"
              strokeDasharray={seg.dasharray}
              strokeDashoffset={seg.dashoffset}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
              style={{ transition: 'stroke-dasharray 320ms ease, stroke-dashoffset 320ms ease' }}
            />
          ))}

          {/* Orbital sockets & live circular progress arcs for all 7 elements */}
          {nodes.map((n) => {
            const color = n.stat.element.accentColor;
            return (
              <g key={`socket-${n.stat.element.id}`}>
                {/* Outer faint socket ring */}
                <circle
                  cx={n.pos.x}
                  cy={n.pos.y}
                  r={NODE_ARC_RADIUS + (n.isSelected ? 7 : 3)}
                  fill="none"
                  stroke={n.isSelected ? color : 'rgba(201,183,242,0.12)'}
                  strokeOpacity={n.isSelected ? 0.5 : 1}
                  strokeWidth={n.isSelected ? 1.5 : 1}
                  style={{ transition: 'r 220ms ease, stroke 220ms ease' }}
                />
                {/* Background progress track */}
                <circle
                  cx={n.pos.x}
                  cy={n.pos.y}
                  r={NODE_ARC_RADIUS}
                  fill="#0D0915"
                  stroke="rgba(201,183,242,0.14)"
                  strokeWidth="3"
                />
                {/* Live point share arc */}
                {n.progressRatio > 0 && (
                  <circle
                    cx={n.pos.x}
                    cy={n.pos.y}
                    r={NODE_ARC_RADIUS}
                    fill="none"
                    stroke={color}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeDasharray={NODE_ARC_CIRCUMFERENCE}
                    strokeDashoffset={n.strokeDashoffset}
                    transform={`rotate(-90 ${n.pos.x} ${n.pos.y})`}
                    style={{ transition: 'stroke-dashoffset 360ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Central Core Medallion — THE PERSONAL CODE */}
        <div
          className="rules-wheel-core absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center text-center rounded-full pointer-events-none"
          style={{ '--rc-wheel-active': activeColor } as React.CSSProperties}
        >
          <span className="rules-font-display text-[12px] sm:text-xs tracking-[0.16em] uppercase text-[#C9B7F2] leading-tight px-3">
            <span className="hidden sm:inline">THE PERSONAL CODE</span>
            <span className="sm:hidden">CODE</span>
          </span>
          <strong className="rules-font-mono text-2xl sm:text-5xl font-bold text-[#F4EFFB] leading-none mt-1 sm:mt-2 tabular-nums">
            {totalPoints.toLocaleString()}
          </strong>
          <span className="text-[12px] sm:text-xs tracking-[0.14em] uppercase text-[#A69BB8] mt-0.5 sm:mt-1">
            {totalPoints === 1 ? 'Point' : 'Points'}
          </span>
          <div className="hidden sm:flex items-center gap-3 mt-3 pt-2.5 border-t border-[rgba(201,183,242,0.16)] text-xs text-[#A69BB8] rules-font-mono">
            <span>
              <b className="text-[#F4EFFB] font-semibold">{totalRules}</b> {totalRules === 1 ? 'rule' : 'rules'}
            </span>
            <span className="text-[rgba(201,183,242,0.3)]">/</span>
            <span>
              <b className="text-[#F4EFFB] font-semibold">{totalCompletions}</b> logged
            </span>
          </div>
        </div>

        {/* 7 Polar-Positioned Interactive Element Node Buttons */}
        {nodes.map((n) => {
          const { element, points, ruleCount } = n.stat;
          const color = element.accentColor;
          // Position desktop label cleanly away from center core and adjacent beams
          const isTopArc = n.idx === 0 || n.idx === 1 || n.idx === 6;
          const labelClass = isTopArc ? 'bottom-full mb-3' : 'top-full mt-3';

          return (
            <button
              key={element.id}
              type="button"
              onClick={() => onSelectElement(element.id)}
              onKeyDown={(e) => handleKeyDown(e, n.idx)}
              aria-pressed={n.isSelected}
              aria-label={`Element 0${element.slot}: ${element.name}, ${points} points, ${ruleCount} rules`}
              style={
                {
                  left: `${n.xPct}%`,
                  top: `${n.yPct}%`,
                  '--rc-node-accent': color,
                } as React.CSSProperties
              }
              className={`rules-wheel-node ${n.isSelected ? 'is-selected' : ''}`}
            >
              <span
                className="flex items-center justify-center rounded-full"
                style={{ color }}
              >
                <RulesIcon icon={element.icon} size={20} className="w-[18px] h-[18px] sm:w-[22px] sm:h-[22px]" />
              </span>
              <span className="rules-font-mono text-[12px] font-bold leading-none tabular-nums text-[#F4EFFB]">
                {points}
              </span>

              {/* Desktop outer nameplate (kept strictly hidden on cramped mobile circles; mobile shows full active readout directly beneath + clean 7-chip bar) */}
              <span
                className={`hidden sm:flex flex-col items-center pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-[3px] border transition ${labelClass} ${
                  n.isSelected
                    ? 'border-[rgba(201,183,242,0.44)] bg-[#14101F]/95 text-[#F4EFFB]'
                    : 'border-[rgba(201,183,242,0.12)] bg-[#07060B]/88 text-[#C2B7D6]'
                }`}
              >
                <span className="text-[12px] font-semibold tracking-wide max-w-[132px] truncate leading-tight">
                  {element.name}
                </span>
                <span className="rules-font-mono text-[12px] text-[#9B8FB0] leading-tight">
                  0{element.slot}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact mobile-only accessible 7-slot selector strip so every custom name is legible without cluttering the wheel */}
      <div className="sm:hidden mt-4 grid grid-cols-2 gap-2" aria-label="Quick element selector">
        {nodes.map((n) => {
          const { element, points } = n.stat;
          return (
            <button
              key={`mob-${element.id}`}
              type="button"
              onClick={() => onSelectElement(element.id)}
              aria-pressed={n.isSelected}
              className={`min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] border text-left transition ${
                n.idx === 6 ? 'col-span-2' : ''
              } ${
                n.isSelected
                  ? 'border-[var(--rc-mob-accent)] bg-[#1B1529] text-[#F4EFFB]'
                  : 'border-[rgba(201,183,242,0.12)] bg-[#14101F]/80 text-[#C2B7D6]'
              }`}
              style={{ '--rc-mob-accent': element.accentColor } as React.CSSProperties}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="rules-font-mono text-xs shrink-0" style={{ color: element.accentColor }}>
                  0{element.slot}
                </span>
                <span className="text-xs font-semibold truncate">{element.name}</span>
              </span>
              <span className="rules-font-mono text-xs font-bold text-[#F4EFFB] tabular-nums shrink-0">
                {points}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
