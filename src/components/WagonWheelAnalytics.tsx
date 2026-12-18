import React, { useMemo, useState } from 'react';
import {
  getShotZoneLabel,
  getWagonWheelZoneForShotZone,
  isLeftHandedBatter,
  SHOT_ZONES,
  WAGON_WHEEL_ZONES,
  WagonWheelZoneId,
} from '../engine/formats';
import {
  ComputedMatchState,
  DeliveryEvent,
  Player,
} from '../engine/types';
import { SahirEmblem } from './SahirBrand';

export type WagonScopeFilter = 'current' | 'inn1' | 'inn2' | 'match';
export type WagonPlayerMode = 'all' | 'batter' | 'bowler';
export type WagonRunFilter = 'all' | 'boundaries' | 'fours' | 'sixes';

interface WagonWheelAnalyticsProps {
  match: ComputedMatchState;
  events: readonly DeliveryEvent[];
  initialScope?: WagonScopeFilter;
  compact?: boolean;
  onOpenSettings?: () => void;
}

interface PlottedShot {
  event: DeliveryEvent;
  canonicalZone: WagonWheelZoneId;
  zoneLabel: string;
  batterName: string;
  batterStyle: string;
  bowlerName: string;
  runs: number;
  isFour: boolean;
  isSix: boolean;
  angleDeg: number;
  radius: number;
  x2: number;
  y2: number;
  color: string;
}

function polarPoint(cx: number, cy: number, r: number, compassDeg: number) {
  const rad = ((compassDeg - 90) * Math.PI) / 180;
  return {
    x: cx + Math.cos(rad) * r,
    y: cy + Math.sin(rad) * r,
  };
}

function getZoneBaseAngle(zone: DeliveryEvent['shotZone']): number {
  if (!zone) return 180;
  return SHOT_ZONES.find((z) => z.id === zone)?.angleDeg ?? 180;
}

export const WagonWheelAnalytics: React.FC<WagonWheelAnalyticsProps> = ({
  match,
  events,
  initialScope = 'current',
  compact = false,
  onOpenSettings,
}) => {
  const [scope, setScope] = useState<WagonScopeFilter>(initialScope);
  const [playerMode, setPlayerMode] = useState<WagonPlayerMode>('all');
  const [selectedBatterId, setSelectedBatterId] = useState<string>('');
  const [selectedBowlerId, setSelectedBowlerId] = useState<string>('');
  const [runFilter, setRunFilter] = useState<WagonRunFilter>('all');
  const [highlightedZone, setHighlightedZone] = useState<WagonWheelZoneId | null>(null);
  const [inspectedShotId, setInspectedShotId] = useState<string | null>(null);

  const playerLookup = useMemo(() => {
    const map = new Map<string, Player>();
    const addTeam = (players: Player[] | undefined) => {
      players?.forEach((p) => map.set(p.id, p));
    };
    addTeam(match.config.teamA.players);
    addTeam(match.config.teamA.substitutes);
    addTeam(match.config.teamB.players);
    addTeam(match.config.teamB.substitutes);
    return map;
  }, [match.config.teamA, match.config.teamB]);

  const scopedEvents = useMemo(() => {
    if (scope === 'match') return events;
    const targetInnings =
      scope === 'current'
        ? match.activeInningsNumber
        : scope === 'inn1'
          ? 1
          : 2;
    return events.filter((e) => e.innings === targetInnings);
  }, [events, scope, match.activeInningsNumber]);

  const capturedScopedEvents = useMemo(
    () => scopedEvents.filter((e) => Boolean(e.shotZone)),
    [scopedEvents]
  );

  // Batters and bowlers present in the scoped events (prefer those with shots, fallback to active innings players)
  const { batterOptions, bowlerOptions } = useMemo(() => {
    const batIds = new Set<string>();
    const bowlIds = new Set<string>();
    capturedScopedEvents.forEach((e) => {
      batIds.add(e.strikerId);
      bowlIds.add(e.bowlerId);
    });
    if (batIds.size === 0) {
      scopedEvents.forEach((e) => {
        batIds.add(e.strikerId);
        bowlIds.add(e.bowlerId);
      });
    }
    const toList = (ids: Set<string>) =>
      Array.from(ids)
        .map((id) => playerLookup.get(id))
        .filter((p): p is Player => Boolean(p));

    return {
      batterOptions: toList(batIds),
      bowlerOptions: toList(bowlIds),
    };
  }, [capturedScopedEvents, scopedEvents, playerLookup]);

  const effectiveBatterId =
    playerMode === 'batter'
      ? batterOptions.some((b) => b.id === selectedBatterId)
        ? selectedBatterId
        : batterOptions[0]?.id ?? ''
      : '';

  const effectiveBowlerId =
    playerMode === 'bowler'
      ? bowlerOptions.some((b) => b.id === selectedBowlerId)
        ? selectedBowlerId
        : bowlerOptions[0]?.id ?? ''
      : '';

  const selectedBatterPlayer = effectiveBatterId
    ? playerLookup.get(effectiveBatterId)
    : undefined;
  const isLhbView =
    playerMode === 'batter' && selectedBatterPlayer
      ? isLeftHandedBatter(selectedBatterPlayer.battingStyle)
      : false;

  const filteredEvents = useMemo(() => {
    return capturedScopedEvents.filter((e) => {
      if (playerMode === 'batter' && effectiveBatterId && e.strikerId !== effectiveBatterId) {
        return false;
      }
      if (playerMode === 'bowler' && effectiveBowlerId && e.bowlerId !== effectiveBowlerId) {
        return false;
      }
      const isFour =
        e.boundaryType === 'four' || (e.runsOffBat === 4 && !e.isAllRun);
      const isSix =
        e.boundaryType === 'six' || (e.runsOffBat === 6 && !e.isAllRun);
      if (runFilter === 'fours' && !isFour) return false;
      if (runFilter === 'sixes' && !isSix) return false;
      if (runFilter === 'boundaries' && !isFour && !isSix) return false;
      return true;
    });
  }, [
    capturedScopedEvents,
    playerMode,
    effectiveBatterId,
    effectiveBowlerId,
    runFilter,
  ]);

  const cx = 160;
  const cy = 160;
  const creaseY = 146;
  const rRing = 78;
  const rBoundary = 132;

  const plottedShots: PlottedShot[] = useMemo(() => {
    return filteredEvents.map((e, idx) => {
      const zone = e.shotZone!;
      const canonicalZone = getWagonWheelZoneForShotZone(zone);
      const zoneDef = WAGON_WHEEL_ZONES.find((z) => z.id === canonicalZone)!;
      const isFour =
        e.boundaryType === 'four' || (e.runsOffBat === 4 && !e.isAllRun);
      const isSix =
        e.boundaryType === 'six' || (e.runsOffBat === 6 && !e.isAllRun);
      const runs = e.runsOffBat > 0 ? e.runsOffBat : Math.max(0, e.extraRuns);

      const baseAngle = getZoneBaseAngle(zone);
      // Deterministic angular spread inside sector bounds so shots never stack invisibly
      const spreadPattern = [0, -7, 7, -13, 13, -4, 4, -10, 10];
      const offset = spreadPattern[idx % spreadPattern.length];
      let rawDeg = baseAngle + offset;
      rawDeg = Math.max(zoneDef.startDeg + 4, Math.min(zoneDef.endDeg - 4, rawDeg));
      const finalDeg = isLhbView ? (360 - rawDeg + 360) % 360 : rawDeg;

      let radius = 64;
      if (isSix || e.shotDistance === 'maximum') {
        radius = rBoundary + 12;
      } else if (isFour || e.shotDistance === 'boundary') {
        radius = rBoundary - 2;
      } else if (e.shotDistance === 'outfield' || runs >= 2) {
        radius = 96 + (idx % 3) * 5;
      } else if (e.shotDistance === 'ring' || runs === 1) {
        radius = 54 + (idx % 3) * 6;
      } else {
        radius = 48;
      }

      const endPt = polarPoint(cx, cy, radius, finalDeg);
      const color = isSix ? '#184285' : isFour ? '#0095D9' : '#64748B';
      const batter = playerLookup.get(e.strikerId);
      const bowler = playerLookup.get(e.bowlerId);

      return {
        event: e,
        canonicalZone,
        zoneLabel: getShotZoneLabel(zone),
        batterName: batter?.shortName ?? 'Batter',
        batterStyle: batter?.battingStyle ?? 'RHB',
        bowlerName: bowler?.shortName ?? 'Bowler',
        runs,
        isFour,
        isSix,
        angleDeg: finalDeg,
        radius,
        x2: endPt.x,
        y2: endPt.y,
        color,
      };
    });
  }, [filteredEvents, isLhbView, playerLookup]);

  const zoneBreakdown = useMemo(() => {
    const totals = new Map<
      WagonWheelZoneId,
      { shots: number; runs: number; fours: number; sixes: number }
    >();
    WAGON_WHEEL_ZONES.forEach((z) => {
      totals.set(z.id, { shots: 0, runs: 0, fours: 0, sixes: 0 });
    });

    plottedShots.forEach((s) => {
      const bucket = totals.get(s.canonicalZone)!;
      bucket.shots += 1;
      bucket.runs += s.runs;
      if (s.isFour) bucket.fours += 1;
      if (s.isSix) bucket.sixes += 1;
    });

    const totalRuns = plottedShots.reduce((acc, s) => acc + s.runs, 0);
    const totalShots = plottedShots.length;
    const totalFours = plottedShots.filter((s) => s.isFour).length;
    const totalSixes = plottedShots.filter((s) => s.isSix).length;

    const rows = WAGON_WHEEL_ZONES.map((z) => {
      const b = totals.get(z.id)!;
      const pct = totalRuns > 0 ? Math.round((b.runs / totalRuns) * 100) : 0;
      return {
        id: z.id,
        label: z.label,
        side: z.side,
        ...b,
        pct,
      };
    }).sort((a, b) => b.runs - a.runs || b.shots - a.shots);

    return {
      rows,
      totalRuns,
      totalShots,
      totalFours,
      totalSixes,
    };
  }, [plottedShots]);

  const inspectedShot =
    plottedShots.find((s) => s.event.eventId === inspectedShotId) ?? null;

  const hasInn2 = Boolean(match.inningsMap[2]) || events.some((e) => e.innings === 2);

  return (
    <section
      aria-label="Wagon Wheel Analytics"
      className="scoresheet-card overflow-hidden"
    >
      {/* Scoresheet Section Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#1E293B] uppercase tracking-wide">
            Wagon Wheel Analytics
          </h2>
          <p className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
            {zoneBreakdown.totalShots} captured shot
            {zoneBreakdown.totalShots === 1 ? '' : 's'} · {zoneBreakdown.totalRuns} runs ·{' '}
            {zoneBreakdown.totalFours} fours · {zoneBreakdown.totalSixes} sixes
          </p>
        </div>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-[11px] font-bold text-[#184285] hover:text-[#0095D9] underline cursor-pointer"
          >
            Shot Capture Settings
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Scope Segmented Control */}
          <div className="inline-flex items-center p-0.5 bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { id: 'current', label: 'Current Inn', disabled: false },
                { id: 'inn1', label: '1st Inn', disabled: false },
                { id: 'inn2', label: '2nd Inn', disabled: !hasInn2 },
                { id: 'match', label: 'Match Total', disabled: false },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={opt.disabled}
                onClick={() => {
                  setScope(opt.id);
                  setInspectedShotId(null);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  scope === opt.id
                    ? 'bg-[#184285] text-white'
                    : 'text-[#475569] hover:text-[#184285]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Run Filter Segmented Control */}
          <div className="inline-flex items-center p-0.5 bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: 'All Shots' },
                { id: 'boundaries', label: '4s & 6s' },
                { id: 'fours', label: '4s Only' },
                { id: 'sixes', label: '6s Only' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRunFilter(opt.id);
                  setInspectedShotId(null);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  runFilter === opt.id
                    ? 'bg-[#0095D9] text-white'
                    : 'text-[#475569] hover:text-[#184285]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Player Filter Row */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-white border border-[#E2E8F0] rounded-lg">
            {(
              [
                { id: 'all', label: 'All Batters' },
                { id: 'batter', label: 'Batter' },
                { id: 'bowler', label: 'Bowler' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPlayerMode(m.id);
                  setInspectedShotId(null);
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                  playerMode === m.id
                    ? 'bg-[#184285] text-white'
                    : 'text-[#475569] hover:text-[#184285]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {playerMode === 'batter' && (
            <select
              aria-label="Filter by batter"
              value={effectiveBatterId}
              onChange={(e) => {
                setSelectedBatterId(e.target.value);
                setInspectedShotId(null);
              }}
              className="h-8 px-2.5 text-xs font-semibold bg-white border border-[#CBD5E1] rounded-lg text-[#184285] min-w-[160px] max-w-full"
            >
              {batterOptions.length === 0 ? (
                <option value="">No batters available</option>
              ) : (
                batterOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({isLeftHandedBatter(p.battingStyle) ? 'LHB' : 'RHB'})
                  </option>
                ))
              )}
            </select>
          )}

          {playerMode === 'bowler' && (
            <select
              aria-label="Filter by bowler"
              value={effectiveBowlerId}
              onChange={(e) => {
                setSelectedBowlerId(e.target.value);
                setInspectedShotId(null);
              }}
              className="h-8 px-2.5 text-xs font-semibold bg-white border border-[#CBD5E1] rounded-lg text-[#184285] min-w-[160px] max-w-full"
            >
              {bowlerOptions.length === 0 ? (
                <option value="">No bowlers available</option>
              ) : (
                bowlerOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              )}
            </select>
          )}

          {/* Color Legend */}
          <div className="ml-auto flex items-center gap-3 text-[11px] font-medium text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0095D9]" />
              4s
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#184285] ring-2 ring-[#0EA5E9]/40" />
              6s
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#64748B]" />
              1–3s
            </span>
          </div>
        </div>
      </div>

      {/* Main Content: Field Wheel + Breakdown Table */}
      {capturedScopedEvents.length === 0 ? (
        <div className="px-5 py-10 text-center flex flex-col items-center gap-2.5 bg-white">
          <SahirEmblem className="w-7 h-7 opacity-40" />
          <div className="text-xs font-semibold text-[#1E293B]">
            No wagon wheel shots captured in this scope yet.
          </div>
          <p className="text-[11px] text-[#64748B] max-w-md">
            With &ldquo;Show wagon wheels&rdquo; enabled in Match Settings, scoring a 4 or 6 prompts the 8-zone wheel, or you can attach shot zones anytime in Edit Ball.
          </p>
        </div>
      ) : (
        <div
          className={`p-4 sm:p-5 bg-white grid gap-5 items-start ${
            compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
          }`}
        >
          {/* Left: Wagon Wheel SVG Diagram */}
          <div
            className={`flex flex-col items-center gap-2.5 ${
              compact ? '' : 'lg:col-span-5'
            }`}
          >
            <div className="w-full max-w-[300px] flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider px-1">
              <span className={isLhbView ? 'text-[#0095D9]' : 'text-[#184285]'}>
                {isLhbView ? '← LEG SIDE' : '← OFF SIDE'}
              </span>
              <span className="font-mono text-[#64748B]">
                {playerMode === 'batter' && selectedBatterPlayer
                  ? `${selectedBatterPlayer.shortName} (${isLhbView ? 'LHB' : 'RHB'})`
                  : 'BATTER ORIENTATION'}
              </span>
              <span className={isLhbView ? 'text-[#184285]' : 'text-[#0095D9]'}>
                {isLhbView ? 'OFF SIDE →' : 'LEG SIDE →'}
              </span>
            </div>

            <svg
              viewBox="0 0 320 320"
              className="w-full max-w-[290px] sm:max-w-[310px] aspect-square select-none"
              role="img"
              aria-label="Wagon wheel shot distribution chart"
            >
              {/* Outfield Grass Surface */}
              <circle
                cx={cx}
                cy={cy}
                r={rBoundary + 14}
                fill="#F8FAFC"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <circle
                cx={cx}
                cy={cy}
                r={rBoundary}
                fill="#FFFFFF"
                stroke="#184285"
                strokeOpacity="0.45"
                strokeWidth="1.75"
              />
              <circle
                cx={cx}
                cy={cy}
                r={rRing}
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />

              {/* 8 Sector Divider Lines & Subtle Sector Labels */}
              {WAGON_WHEEL_ZONES.map((z) => {
                const startDeg = isLhbView ? 360 - z.endDeg : z.startDeg;
                const midDeg = isLhbView
                  ? (360 - z.midDeg + 360) % 360
                  : z.midDeg;
                const pBoundary = polarPoint(cx, cy, rBoundary, startDeg);
                const pLabel = polarPoint(cx, cy, 114, midDeg);
                const isZoneActive = highlightedZone === z.id;
                return (
                  <g key={z.id}>
                    <line
                      x1={cx}
                      y1={cy}
                      x2={pBoundary.x}
                      y2={pBoundary.y}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                    <text
                      x={pLabel.x}
                      y={pLabel.y}
                      textAnchor="middle"
                      className="font-sans text-[7.5px] font-bold uppercase tracking-tight pointer-events-none"
                      fill={isZoneActive ? '#184285' : '#94A3B8'}
                    >
                      {z.short}
                    </text>
                  </g>
                );
              })}

              {/* Center Pitch */}
              <rect
                x={cx - 6}
                y={cy - 18}
                width={12}
                height={36}
                rx={2}
                fill="#ECEFF3"
                stroke="#94A3B8"
                strokeWidth="1"
              />

              {/* Shot Lines Radiating From Crease */}
              {plottedShots.map((s) => {
                const isSelected = inspectedShotId === s.event.eventId;
                const isZoneHighlighted =
                  !highlightedZone || highlightedZone === s.canonicalZone;
                const opacity = isSelected
                  ? 1
                  : isZoneHighlighted
                    ? s.isSix || s.isFour
                      ? 0.9
                      : 0.72
                    : 0.16;

                return (
                  <g
                    key={s.event.eventId}
                    onClick={() =>
                      setInspectedShotId((cur) =>
                        cur === s.event.eventId ? null : s.event.eventId
                      )
                    }
                    className="cursor-pointer"
                  >
                    {s.isSix && (
                      <line
                        x1={cx}
                        y1={creaseY}
                        x2={s.x2}
                        y2={s.y2}
                        stroke="#0EA5E9"
                        strokeOpacity={opacity * 0.45}
                        strokeWidth={isSelected ? 6 : 4.5}
                        strokeLinecap="round"
                      />
                    )}
                    <line
                      x1={cx}
                      y1={creaseY}
                      x2={s.x2}
                      y2={s.y2}
                      stroke={s.color}
                      strokeOpacity={opacity}
                      strokeWidth={
                        isSelected
                          ? 3.4
                          : s.isSix
                            ? 2.5
                            : s.isFour
                              ? 2.1
                              : 1.5
                      }
                      strokeLinecap="round"
                    />
                    <circle
                      cx={s.x2}
                      cy={s.y2}
                      r={isSelected ? 4.5 : s.isSix ? 3.4 : s.isFour ? 2.8 : 2.2}
                      fill={s.color}
                      fillOpacity={opacity}
                      stroke="#FFFFFF"
                      strokeWidth="0.9"
                    />
                  </g>
                );
              })}

              {/* Crease Origin Marker */}
              <circle
                cx={cx}
                cy={creaseY}
                r={3.5}
                fill="#184285"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            </svg>

            {/* Inspected Shot Micro-Readout */}
            <div className="w-full max-w-[310px] min-h-[34px] px-3 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[11px] flex items-center justify-between gap-2">
              {inspectedShot ? (
                <>
                  <span className="font-semibold text-[#1E293B] truncate">
                    {inspectedShot.event.over}.{inspectedShot.event.ballInOver} ·{' '}
                    {inspectedShot.batterName} vs {inspectedShot.bowlerName} ·{' '}
                    {inspectedShot.zoneLabel}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#184285] shrink-0">
                    {inspectedShot.runs}r
                  </span>
                </>
              ) : (
                <span className="text-[#64748B]">
                  {plottedShots.length === 0
                    ? 'No shots match the selected filter.'
                    : 'Tap any shot line or table row to inspect zone details.'}
                </span>
              )}
            </div>
          </div>

          {/* Right: Zone Breakdown Table */}
          <div className={compact ? 'min-w-0' : 'lg:col-span-7 min-w-0'}>
            <div className="border border-[#E2E8F0] rounded-xl overflow-x-auto modal-scroll">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#ECEFF3] border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    <th className="py-2.5 pl-3.5 text-left">Zone</th>
                    <th className="py-2.5 px-2 text-right">Shots</th>
                    <th className="py-2.5 px-2 text-right">Runs</th>
                    <th className="py-2.5 px-2 text-right">4s</th>
                    <th className="py-2.5 px-2 text-right">6s</th>
                    <th className="py-2.5 pr-3.5 text-right">% Runs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {zoneBreakdown.rows.map((row) => {
                    const isHighlighted = highlightedZone === row.id;
                    return (
                      <tr
                        key={row.id}
                        onClick={() =>
                          setHighlightedZone((cur) => (cur === row.id ? null : row.id))
                        }
                        className={`transition-colors cursor-pointer ${
                          isHighlighted
                            ? 'bg-[#EFF6FF]'
                            : row.shots > 0
                              ? 'bg-white hover:bg-[#F8FAFC]'
                              : 'bg-white/60 text-[#94A3B8] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <td className="py-2.5 pl-3.5 font-semibold text-[#1E293B]">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                row.side === 'off'
                                  ? 'bg-[#184285]'
                                  : row.side === 'leg'
                                    ? 'bg-[#0095D9]'
                                    : 'bg-[#64748B]'
                              }`}
                            />
                            <span className={row.shots === 0 ? 'text-[#94A3B8] font-medium' : ''}>
                              {row.label}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#475569]">
                          {row.shots}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#1E293B]">
                          {row.runs}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0095D9] font-semibold">
                          {row.fours}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#184285] font-semibold">
                          {row.sixes}
                        </td>
                        <td className="py-2.5 pr-3.5 text-right font-mono tabular-nums text-[#475569]">
                          <div className="inline-flex items-center justify-end gap-1.5 min-w-[54px]">
                            <span className="hidden sm:inline-block w-10 h-1.5 rounded-full bg-[#ECEFF3] overflow-hidden">
                              <span
                                className="block h-full bg-[#0095D9] rounded-full"
                                style={{ width: `${row.pct}%` }}
                              />
                            </span>
                            <span>{row.pct}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t border-[#CBD5E1] font-mono tabular-nums text-xs font-bold text-[#184285]">
                    <td className="py-2.5 pl-3.5 font-sans">Total</td>
                    <td className="py-2.5 px-2 text-right">{zoneBreakdown.totalShots}</td>
                    <td className="py-2.5 px-2 text-right">{zoneBreakdown.totalRuns}</td>
                    <td className="py-2.5 px-2 text-right">{zoneBreakdown.totalFours}</td>
                    <td className="py-2.5 px-2 text-right">{zoneBreakdown.totalSixes}</td>
                    <td className="py-2.5 pr-3.5 text-right">
                      {zoneBreakdown.totalRuns > 0 ? '100%' : '0%'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
