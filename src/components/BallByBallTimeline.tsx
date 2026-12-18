import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Pencil, Plus } from 'lucide-react';
import { formatDismissalText, getResolvedMatchRules } from '../engine/cricketEngine';
import { DISMISSAL_META, getShotZoneLabel } from '../engine/formats';
import { ComputedBallSummary, ComputedMatchState, DeliveryEvent, Team } from '../engine/types';
import { SahirEmblem } from './SahirBrand';

interface BallByBallTimelineProps {
  match: ComputedMatchState;
  onEditBall: (event: DeliveryEvent) => void;
  onInsertAt: (params: {
    inningsNumber: number;
    insertAtInningsIndex: number;
    anchorLabel: string;
  }) => void;
  className?: string;
}

function timelineBadgeMeta(b: ComputedBallSummary): {
  label: string;
  classes: string;
} {
  const ev = b.event;
  if (b.isWicket || b.code === 'RO' || b.code === 'TO') {
    return {
      label: b.code.startsWith('W') ? b.code : 'W',
      classes: 'bg-[#E14B5A] text-white border-[#DC2626]',
    };
  }
  if (b.code === 'RH') {
    return {
      label: 'RH',
      classes: 'bg-amber-100 text-amber-800 border-amber-300',
    };
  }
  if (b.isBoundary) {
    return {
      label: String(ev.runsOffBat),
      classes: 'bg-[#10B981] text-white border-[#059669]',
    };
  }
  if (ev.extraType === 'wide') {
    return {
      label: ev.extraRuns === 1 ? 'Wd' : `${ev.extraRuns}Wd`,
      classes: 'bg-[#475569] text-white border-[#334155]',
    };
  }
  if (ev.extraType === 'noball') {
    return {
      label: b.code === '1NB' ? 'NB' : b.code.replace('1NB', 'NB'),
      classes: 'bg-[#475569] text-white border-[#334155]',
    };
  }
  if (b.isExtra) {
    return {
      label: b.code,
      classes: 'bg-[#475569] text-white border-[#334155]',
    };
  }
  if (ev.runsOffBat === 0) {
    return {
      label: '•',
      classes: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
    };
  }
  return {
    label: String(ev.runsOffBat),
    classes: 'bg-[#EFF6FF] text-[#184285] border-[#BFDBFE]',
  };
}

function formatEventDescription(
  b: ComputedBallSummary,
  bowlingTeam: Team,
  wideBase: number,
  nbBase: number
): string {
  const ev = b.event;
  if (ev.wicketType === 'retired_hurt') return 'RETIRED HURT';
  if (ev.wicketType === 'retired_out') return 'RETIRED OUT';
  if (ev.wicketType === 'timed_out') return 'TIMED OUT';
  if (ev.extraType === 'penalty') {
    return `${ev.extraRuns} PENALTY RUNS${ev.penaltyReason ? ` (${ev.penaltyReason.toUpperCase()})` : ''}`;
  }

  const parts: string[] = [];
  if (ev.extraType === 'wide') {
    const ran = Math.max(0, ev.extraRuns - wideBase);
    parts.push(ran > 0 ? `WIDE + ${ran} RUN${ran === 1 ? '' : 'S'}` : 'WIDE');
  } else if (ev.extraType === 'noball') {
    const other = Math.max(0, ev.extraRuns - nbBase);
    if (ev.runsOffBat > 0) {
      parts.push(`NO BALL + ${ev.runsOffBat} RUN${ev.runsOffBat === 1 ? '' : 'S'}`);
    } else if (other > 0 && ev.noballExtraKind && ev.noballExtraKind !== 'none') {
      parts.push(
        `NO BALL + ${other} ${ev.noballExtraKind === 'bye' ? 'BYE' : 'LEG BYE'}${other === 1 ? '' : 'S'}`
      );
    } else {
      parts.push('NO BALL');
    }
  } else if (ev.extraType === 'bye') {
    parts.push(`${ev.extraRuns} BYE${ev.extraRuns === 1 ? '' : 'S'}`);
  } else if (ev.extraType === 'legbye') {
    parts.push(`${ev.extraRuns} LEG BYE${ev.extraRuns === 1 ? '' : 'S'}`);
  } else if (ev.runsOffBat === 4 && !ev.isAllRun) {
    parts.push('4 RUNS · FOUR');
  } else if (ev.runsOffBat === 6 && !ev.isAllRun) {
    parts.push('6 RUNS · SIX');
  } else {
    parts.push(
      `${ev.runsOffBat} RUN${ev.runsOffBat === 1 ? '' : 'S'}${ev.isAllRun ? ' (ALL RUN)' : ''}`
    );
  }

  if (ev.wicketType !== 'none') {
    parts.push(
      `WICKET (${DISMISSAL_META[ev.wicketType].label.toUpperCase()} · ${formatDismissalText(ev, bowlingTeam)})`
    );
  }

  if (ev.shotZone) {
    parts.push(getShotZoneLabel(ev.shotZone));
  }

  return parts.join(' · ');
}

export const BallByBallTimeline: React.FC<BallByBallTimelineProps> = ({
  match,
  onEditBall,
  onInsertAt,
  className = '',
}) => {
  const [selectedInnings, setSelectedInnings] = useState<number>(
    match.activeInningsNumber
  );

  useEffect(() => {
    setSelectedInnings(match.activeInningsNumber);
  }, [match.activeInningsNumber]);

  const viewInningsNumber = match.inningsMap[selectedInnings]
    ? selectedInnings
    : match.activeInningsNumber;
  const inn = match.inningsMap[viewInningsNumber];
  const rules = useMemo(() => getResolvedMatchRules(match.config), [match.config]);

  const playerLookup = useMemo(() => {
    const bat = new Map<string, string>();
    const bowl = new Map<string, string>();
    inn.battingTeam.players.forEach((p) => bat.set(p.id, p.shortName));
    inn.bowlingTeam.players.forEach((p) => bowl.set(p.id, p.shortName));
    return { bat, bowl };
  }, [inn]);

  const inningsIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    inn.ballSummaries.forEach((b, idx) => map.set(b.event.eventId, idx));
    return map;
  }, [inn.ballSummaries]);

  const oversNewestFirst = useMemo(
    () => [...inn.overs].reverse(),
    [inn.overs]
  );

  return (
    <section
      aria-label="Ball-by-Ball Timeline"
      className={`bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs flex flex-col ${className}`}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F4F6F9] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-[#1E293B]">
            Ball-by-Ball
          </h3>
          <p className="text-[11px] font-mono tabular-nums text-[#475569]">
            {inn.battingTeam.shortCode} {inn.runs}/{inn.wickets} · {inn.oversDisplay} ov ({inn.ballSummaries.length} balls)
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {match.inningsOrder.length > 1 && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#E2E8F0]">
              {match.inningsOrder.map((n) => {
                const active = viewInningsNumber === n;
                const label =
                  n <= 2 ? `Inn ${n}` : `SO ${Math.ceil((n - 2) / 2)}.${n % 2 === 1 ? '1' : '2'}`;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSelectedInnings(n)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#184285] text-white'
                        : 'text-[#475569] hover:text-[#184285]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              onInsertAt({
                inningsNumber: viewInningsNumber,
                insertAtInningsIndex: inn.ballSummaries.length,
                anchorLabel: `End (${inn.oversDisplay})`,
              })
            }
            className="min-h-[34px] px-2.5 text-[11px] font-bold bg-[#184285] hover:bg-[#256BB2] text-white rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Insert Ball
          </button>
        </div>
      </div>

      {/* Rule Warnings Banner (from edits/inserts) */}
      {inn.validationWarnings.length > 0 && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-start gap-2 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-bold text-amber-900">
              {inn.validationWarnings.length} Rule Warning
              {inn.validationWarnings.length === 1 ? '' : 's'} Detected
            </div>
            <div className="text-[11px] text-amber-800 truncate">
              {inn.validationWarnings[0]}
            </div>
          </div>
        </div>
      )}

      {/* Over-by-Over Grouped Deliveries */}
      <div className="flex-1 min-h-0 overflow-y-auto modal-scroll lg:max-h-[760px] divide-y divide-[#E2E8F0]">
        {oversNewestFirst.length === 0 ? (
          <div className="py-12 px-4 text-center flex flex-col items-center gap-3 bg-white">
            <SahirEmblem className="w-8 h-8 opacity-45" />
            <div className="text-xs text-[#64748B] max-w-xs">
              No deliveries recorded in Innings {viewInningsNumber} yet. Score from the keypad or insert a ball directly.
            </div>
            <button
              type="button"
              onClick={() =>
                onInsertAt({
                  inningsNumber: viewInningsNumber,
                  insertAtInningsIndex: 0,
                  anchorLabel: '0.1',
                })
              }
              className="px-3.5 py-2 text-xs font-bold bg-[#184285] hover:bg-[#256BB2] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Insert First Delivery
            </button>
          </div>
        ) : (
          oversNewestFirst.map((over) => {
            const ballsNewestFirst = [...over.balls].reverse();
            return (
              <div key={over.overNumber} className="flex flex-col">
                {/* Sticky Over Summary Header */}
                <div className="sticky top-0 z-10 px-4 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-display text-xs font-extrabold tracking-wide text-[#184285] uppercase">
                      OVER {over.displayOver}
                    </span>
                    <span className="text-[#94A3B8]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#1E293B]">
                      {over.runsInOver} run{over.runsInOver === 1 ? '' : 's'},{' '}
                      {over.teamScoreAtEnd}/{over.teamWicketsAtEnd}
                    </span>
                    {over.isMaiden && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                        M
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-[#475569] truncate">
                    {over.bowlerName}
                  </span>
                </div>

                {/* Delivery Rows */}
                <div className="divide-y divide-[#E2E8F0] bg-white">
                  {ballsNewestFirst.map((b) => {
                    const badge = timelineBadgeMeta(b);
                    const bowlerShort =
                      playerLookup.bowl.get(b.event.bowlerId) ?? 'Bowler';
                    const strikerShort =
                      playerLookup.bat.get(b.event.strikerId) ?? 'Batter';
                    const innIdx = inningsIndexMap.get(b.event.eventId) ?? 0;
                    const isFinalOv = over.overNumber + 1 >= inn.totalOversAllowed;
                    const eventDesc = formatEventDescription(
                      b,
                      inn.bowlingTeam,
                      isFinalOv ? rules.wideFinalOverValue : rules.wideValue,
                      isFinalOv ? rules.noballFinalOverValue : rules.noballValue
                    );

                    return (
                      <div
                        key={b.event.eventId}
                        className={`px-3 sm:px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 transition-colors hover:bg-[#F8FAFC] ${
                          b.warnings.length > 0 ? 'bg-amber-50/70' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                          <span className="w-8 font-mono tabular-nums text-xs font-bold text-[#475569] shrink-0">
                            {b.overLabel}
                          </span>

                          <span
                            className={`min-w-[32px] h-8 px-1.5 rounded-full border font-mono tabular-nums text-xs font-extrabold inline-flex items-center justify-center shrink-0 ${badge.classes}`}
                          >
                            {badge.label}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[#1E293B] truncate flex items-center gap-1.5">
                              <span className="truncate">
                                {bowlerShort} to {strikerShort}
                              </span>
                              {b.wasFreeHit && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-100 border border-amber-300 text-[9px] font-mono font-bold text-amber-800 shrink-0">
                                  FH
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#64748B] truncate">
                              {eventDesc}
                            </div>
                            {b.warnings.length > 0 && (
                              <div className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-amber-700 truncate">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span className="truncate">{b.warnings[0]}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 ml-auto">
                          <button
                            type="button"
                            onClick={() =>
                              onInsertAt({
                                inningsNumber: viewInningsNumber,
                                insertAtInningsIndex: innIdx,
                                anchorLabel: `Before ${b.overLabel}`,
                              })
                            }
                            title={`Insert missed ball at ${b.overLabel}`}
                            className="min-h-[36px] px-2.5 text-[10px] font-bold tracking-wider uppercase rounded-md bg-white text-[#184285] border border-[#CBD5E1] hover:border-[#0095D9] hover:bg-[#EFF6FF] cursor-pointer whitespace-nowrap"
                          >
                            INSERT
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditBall(b.event)}
                            title={`Edit delivery ${b.overLabel}`}
                            className="min-h-[36px] px-2.5 text-[10px] font-bold tracking-wider uppercase rounded-md bg-white text-[#334155] border border-[#CBD5E1] hover:border-[#184285] hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                            EDIT
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
