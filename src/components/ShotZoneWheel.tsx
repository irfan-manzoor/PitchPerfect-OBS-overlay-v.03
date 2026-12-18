import React, { useState } from 'react';
import {
  getShotZoneLabel,
  getWagonWheelZoneForShotZone,
  isLeftHandedBatter,
  WAGON_WHEEL_ZONES,
  WagonWheelZoneId,
} from '../engine/formats';
import { ShotDistance, ShotZone } from '../engine/types';

interface ShotZoneWheelProps {
  value: ShotZone | null;
  onChange: (zone: ShotZone | null) => void;
  battingStyle?: string | null;
  runsHighlight?: number | null;
  mode?: 'instant' | 'select';
  compact?: boolean;
  shotDistance?: ShotDistance | null;
  onShotDistanceChange?: (distance: ShotDistance | null) => void;
}

const DISTANCE_OPTIONS: { id: ShotDistance; label: string }[] = [
  { id: 'ring', label: '30yd Ring' },
  { id: 'outfield', label: 'Outfield' },
  { id: 'boundary', label: 'Boundary' },
  { id: 'maximum', label: 'Maximum (6)' },
];

function polarToCartesian(cx: number, cy: number, r: number, compassDeg: number) {
  const rad = ((compassDeg - 90) * Math.PI) / 180;
  return {
    x: cx + Math.cos(rad) * r,
    y: cy + Math.sin(rad) * r,
  };
}

function buildWedgePath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number
): string {
  const pOuterStart = polarToCartesian(cx, cy, rOuter, startDeg);
  const pOuterEnd = polarToCartesian(cx, cy, rOuter, endDeg);
  const pInnerEnd = polarToCartesian(cx, cy, rInner, endDeg);
  const pInnerStart = polarToCartesian(cx, cy, rInner, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;

  return [
    `M ${pOuterStart.x.toFixed(2)} ${pOuterStart.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${pOuterEnd.x.toFixed(2)} ${pOuterEnd.y.toFixed(2)}`,
    `L ${pInnerEnd.x.toFixed(2)} ${pInnerEnd.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${pInnerStart.x.toFixed(2)} ${pInnerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const ShotZoneWheel: React.FC<ShotZoneWheelProps> = ({
  value,
  onChange,
  battingStyle,
  runsHighlight = null,
  mode = 'select',
  compact = false,
  shotDistance,
  onShotDistanceChange,
}) => {
  const [hoveredZone, setHoveredZone] = useState<WagonWheelZoneId | null>(null);
  const isLhb = isLeftHandedBatter(battingStyle);
  const activeCanonicalZone = value ? getWagonWheelZoneForShotZone(value) : null;

  const cx = 160;
  const cy = 160;
  const creaseY = 146;
  const rInner = 24;
  const rRing = 78;
  const rOuter = 132;

  const displayedZone = hoveredZone ?? activeCanonicalZone;

  const getSectorAngles = (startDeg: number, endDeg: number, midDeg: number) => {
    if (!isLhb) {
      return { start: startDeg, end: endDeg, mid: midDeg };
    }
    return {
      start: 360 - endDeg,
      end: 360 - startDeg,
      mid: (360 - midDeg + 360) % 360,
    };
  };

  const handleSectorClick = (zoneId: WagonWheelZoneId) => {
    if (mode === 'instant') {
      onChange(zoneId);
      return;
    }
    onChange(activeCanonicalZone === zoneId ? null : zoneId);
  };

  const lineStroke =
    runsHighlight === 6 ? '#184285' : runsHighlight === 4 ? '#0095D9' : '#0284C7';
  const lineRadius = runsHighlight === 6 ? rOuter + 10 : rOuter - 2;

  const wheelSvg = (
    <div className="relative flex flex-col items-center">
      {/* Clear OFF SIDE / LEG SIDE Orientation Header */}
      <div className="w-full max-w-[300px] flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider px-1 mb-1">
        <span
          className={
            isLhb ? 'text-[#0095D9]' : 'text-[#184285]'
          }
        >
          {isLhb ? '← LEG SIDE' : '← OFF SIDE'}
        </span>
        <span className="font-mono text-[#64748B]">
          {isLhb ? 'LHB' : 'RHB'}
        </span>
        <span
          className={
            isLhb ? 'text-[#184285]' : 'text-[#0095D9]'
          }
        >
          {isLhb ? 'OFF SIDE →' : 'LEG SIDE →'}
        </span>
      </div>

      <svg
        viewBox="0 0 320 320"
        className={
          compact
            ? 'w-52 h-52 shrink-0 select-none touch-manipulation'
            : 'w-[288px] h-[288px] sm:w-[316px] sm:h-[316px] shrink-0 select-none touch-manipulation'
        }
        role="img"
        aria-label="8-zone cricket wagon wheel shot selector"
      >
        {/* Outer Boundary Apron */}
        <circle
          cx={cx}
          cy={cy}
          r={rOuter + 14}
          fill="#F8FAFC"
          stroke="#E2E8F0"
          strokeWidth="1"
        />

        {/* Keeper / Bowler Orientation Anchors */}
        <text
          x={cx}
          y={13}
          textAnchor="middle"
          className="font-mono text-[8px] font-bold uppercase tracking-wider"
          fill="#64748B"
        >
          KEEPER END
        </text>
        <text
          x={cx}
          y={313}
          textAnchor="middle"
          className="font-mono text-[8px] font-bold uppercase tracking-wider"
          fill="#64748B"
        >
          BOWLER END · STRAIGHT
        </text>

        {/* 8 Interactive Sectors */}
        {WAGON_WHEEL_ZONES.map((z, idx) => {
          const { start, end, mid } = getSectorAngles(z.startDeg, z.endDeg, z.midDeg);
          const isActive = activeCanonicalZone === z.id;
          const isHovered = hoveredZone === z.id;
          const path = buildWedgePath(cx, cy, rInner, rOuter, start, end);
          const labelPos = polarToCartesian(cx, cy, 98, mid);

          const baseFill =
            z.side === 'straight'
              ? '#F1F5F9'
              : idx % 2 === 0
                ? '#FFFFFF'
                : '#F8FAFC';

          const fill = isActive
            ? '#184285'
            : isHovered
              ? '#E0F2FE'
              : baseFill;

          const words = z.short.split(' ');

          return (
            <g
              key={z.id}
              onClick={() => handleSectorClick(z.id)}
              onMouseEnter={() => setHoveredZone(z.id)}
              onMouseLeave={() => setHoveredZone((cur) => (cur === z.id ? null : cur))}
              role="button"
              tabIndex={0}
              aria-label={`Select ${z.label}`}
              aria-pressed={isActive}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSectorClick(z.id);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <path
                d={path}
                fill={fill}
                stroke={isActive ? '#0095D9' : isHovered ? '#0095D9' : '#CBD5E1'}
                strokeWidth={isActive ? '2' : '1'}
                className="transition-colors duration-100"
              />
              {words.length > 1 ? (
                <text
                  x={labelPos.x}
                  y={labelPos.y - 3}
                  textAnchor="middle"
                  className="font-sans text-[9px] font-extrabold tracking-tight pointer-events-none"
                  fill={isActive ? '#FFFFFF' : isHovered ? '#184285' : '#334155'}
                >
                  <tspan x={labelPos.x} dy="0">
                    {words[0]}
                  </tspan>
                  <tspan x={labelPos.x} dy="10">
                    {words.slice(1).join(' ')}
                  </tspan>
                </text>
              ) : (
                <text
                  x={labelPos.x}
                  y={labelPos.y + 3}
                  textAnchor="middle"
                  className="font-sans text-[9.5px] font-extrabold tracking-tight pointer-events-none"
                  fill={isActive ? '#FFFFFF' : isHovered ? '#184285' : '#334155'}
                >
                  {z.short}
                </text>
              )}
            </g>
          );
        })}

        {/* 30-Yard Inner Ring Overlay */}
        <circle
          cx={cx}
          cy={cy}
          r={rRing}
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1"
          strokeDasharray="4 4"
          className="pointer-events-none"
        />

        {/* Boundary Rope Ring */}
        <circle
          cx={cx}
          cy={cy}
          r={rOuter}
          fill="none"
          stroke="#184285"
          strokeOpacity="0.45"
          strokeWidth="1.75"
          className="pointer-events-none"
        />

        {/* Center Pitch & Crease */}
        <circle
          cx={cx}
          cy={cy}
          r={rInner}
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="1.2"
          className="pointer-events-none"
        />
        <rect
          x={cx - 7}
          y={cy - 18}
          width={14}
          height={36}
          rx={2}
          fill="#ECEFF3"
          stroke="#184285"
          strokeWidth="1"
          className="pointer-events-none"
        />
        {/* Batting Crease Line & Striker Marker */}
        <line
          x1={cx - 10}
          y1={creaseY}
          x2={cx + 10}
          y2={creaseY}
          stroke="#184285"
          strokeWidth="1.2"
          className="pointer-events-none"
        />
        <circle
          cx={cx}
          cy={creaseY}
          r={3.2}
          fill="#0095D9"
          stroke="#FFFFFF"
          strokeWidth="1"
          className="pointer-events-none"
        />

        {/* Directional Preview Line for Active or Hovered Sector */}
        {displayedZone &&
          (() => {
            const def = WAGON_WHEEL_ZONES.find((item) => item.id === displayedZone);
            if (!def) return null;
            const { mid } = getSectorAngles(def.startDeg, def.endDeg, def.midDeg);
            const target = polarToCartesian(cx, cy, lineRadius, mid);
            const isPreviewHover = hoveredZone && hoveredZone !== activeCanonicalZone;
            return (
              <g className="pointer-events-none">
                <line
                  x1={cx}
                  y1={creaseY}
                  x2={target.x}
                  y2={target.y}
                  stroke={lineStroke}
                  strokeWidth={isPreviewHover ? '2.5' : '3.5'}
                  strokeLinecap="round"
                  strokeOpacity={isPreviewHover ? 0.55 : 0.95}
                />
                <circle
                  cx={target.x}
                  cy={target.y}
                  r={4.5}
                  fill={lineStroke}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </g>
            );
          })()}
      </svg>
    </div>
  );

  if (mode === 'instant') {
    return wheelSvg;
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex justify-center">{wheelSvg}</div>

      <div className="flex flex-col gap-2.5 min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#1E293B]">
            Shot Zone · {value ? getShotZoneLabel(value) : 'Not specified'}
          </div>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                onShotDistanceChange?.(null);
              }}
              className="text-[11px] font-semibold text-[#184285] hover:text-[#0095D9] underline cursor-pointer shrink-0"
            >
              Clear zone
            </button>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-[#64748B]">
          Tap any of the 8 fielding sectors ({isLhb ? 'Left-Handed' : 'Right-Handed'} crease view) to attach shot direction.
        </p>

        {onShotDistanceChange && (
          <div className="flex flex-col gap-1.5 pt-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              Shot Distance (Optional)
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {DISTANCE_OPTIONS.map((opt) => {
                const active = shotDistance === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onShotDistanceChange(active ? null : opt.id)}
                    className={`min-h-[32px] px-2 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
