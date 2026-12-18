import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, ChevronDown, ChevronUp, FastForward } from 'lucide-react';
import {
  formatBallCode,
  isLegalDeliveryForEvent,
  validateDeliveryEvent,
} from '../engine/cricketEngine';
import { ALL_DISMISSAL_TYPES, DISMISSAL_META } from '../engine/formats';
import { RecordDeliveryPayload } from '../engine/store';
import {
  ComputedMatchState,
  DismissalType,
  ExtraType,
  NoballExtraKind,
  ShotZone,
} from '../engine/types';
import { ballToneClass } from './ScoreStrip';
import { SahirEmblem } from './SahirBrand';
import { ShotZoneWheel } from './ShotZoneWheel';

interface HarnessViewProps {
  match: ComputedMatchState;
  pendingStrikerId: string | null;
  pendingNonStrikerId: string | null;
  pendingBowlerId: string | null;
  onRecordDelivery: (payload: RecordDeliveryPayload) => void;
  onSwapStrike: () => void;
  onSelectBowler: (bowlerId: string) => void;
  onSelectBatters: (strikerId: string, nonStrikerId: string) => void;
  onStartSecondInnings: () => void;
  onStartSuperOver: () => void;
  onCompleteOver: (bowlerId: string) => void;
  onInspectOverEvents: () => void;
}

const RUN_OPTIONS = [0, 1, 2, 3, 4, 6];
const EXTRA_OPTIONS: { id: ExtraType; label: string }[] = [
  { id: 'none', label: 'Legal' },
  { id: 'wide', label: 'Wide (Wd)' },
  { id: 'noball', label: 'No-Ball (NB)' },
  { id: 'bye', label: 'Bye (B)' },
  { id: 'legbye', label: 'Leg-Bye (LB)' },
  { id: 'penalty', label: 'Penalty' },
];

export const HarnessView: React.FC<HarnessViewProps> = ({
  match,
  pendingStrikerId,
  pendingNonStrikerId,
  pendingBowlerId,
  onRecordDelivery,
  onSwapStrike,
  onSelectBowler,
  onSelectBatters,
  onStartSecondInnings,
  onStartSuperOver,
  onCompleteOver,
  onInspectOverEvents,
}) => {
  const inn = match.activeInnings;

  const effectiveStrikerId =
    pendingStrikerId ?? inn.strikerId ?? inn.battingTeam.players[0]?.id ?? '';
  const effectiveNonStrikerId =
    pendingNonStrikerId ?? inn.nonStrikerId ?? inn.battingTeam.players[1]?.id ?? '';
  const effectiveBowlerId =
    pendingBowlerId ??
    (inn.requiresBowlerChange
      ? inn.eligibleBowlers[0]?.playerId ?? inn.currentBowlerId ?? ''
      : inn.currentBowlerId ?? inn.eligibleBowlers[0]?.playerId ?? '');

  const [runsOffBat, setRunsOffBat] = useState<number>(0);
  const [extraType, setExtraType] = useState<ExtraType>('none');
  const [extraRuns, setExtraRuns] = useState<number>(0);
  const [noballExtraKind, setNoballExtraKind] = useState<NoballExtraKind>('none');
  const [wicketType, setWicketType] = useState<DismissalType>('none');
  const [dismissedEnd, setDismissedEnd] = useState<'striker' | 'non_striker'>('striker');
  const [fielderId, setFielderId] = useState<string>('');
  const [crossingsCompleted, setCrossingsCompleted] = useState<boolean>(false);
  const [incomingBatterId, setIncomingBatterId] = useState<string>('');
  const [shotZone, setShotZone] = useState<ShotZone | null>(null);
  const [penaltyReason, setPenaltyReason] = useState<string>('');
  const [showJsonInspector, setShowJsonInspector] = useState<boolean>(true);
  const [inspectorTab, setInspectorTab] = useState<'event' | 'state'>('event');
  const [allowOverrideCommit, setAllowOverrideCommit] = useState<boolean>(false);

  const handleExtraTypeChange = (next: ExtraType) => {
    setExtraType(next);
    if (next === 'none') {
      setExtraRuns(0);
      setNoballExtraKind('none');
    } else if (next === 'wide') {
      setRunsOffBat(0);
      setExtraRuns(1);
      setNoballExtraKind('none');
    } else if (next === 'noball') {
      setExtraRuns(1);
      setNoballExtraKind('none');
    } else if (next === 'bye' || next === 'legbye') {
      setRunsOffBat(0);
      setExtraRuns(1);
      setNoballExtraKind('none');
    } else if (next === 'penalty') {
      setRunsOffBat(0);
      setExtraRuns(5);
      setNoballExtraKind('none');
      setWicketType('none');
    }
  };

  useEffect(() => {
    if (wicketType === 'stumped' && !fielderId) {
      const keeper = inn.bowlingTeam.players.find((p) => p.role === 'keeper');
      if (keeper) setFielderId(keeper.id);
    }
    if (!DISMISSAL_META[wicketType].canDismissNonStriker) {
      setDismissedEnd('striker');
    }
  }, [wicketType, fielderId, inn.bowlingTeam.players]);

  const dismissedPlayerId =
    wicketType === 'none'
      ? null
      : dismissedEnd === 'non_striker'
        ? effectiveNonStrikerId
        : effectiveStrikerId;

  const previewPayload: RecordDeliveryPayload = useMemo(
    () => ({
      innings: inn.inningsNumber,
      strikerId: effectiveStrikerId,
      nonStrikerId: effectiveNonStrikerId,
      bowlerId: effectiveBowlerId,
      runsOffBat,
      extraType,
      extraRuns,
      noballExtraKind: extraType === 'noball' ? noballExtraKind : undefined,
      wicketType,
      dismissedPlayerId,
      fielderId: wicketType !== 'none' && fielderId ? fielderId : null,
      shotZone,
      crossingsCompleted: DISMISSAL_META[wicketType].supportsCrossing
        ? crossingsCompleted
        : undefined,
      incomingBatterId: wicketType !== 'none' && incomingBatterId ? incomingBatterId : null,
      penaltyReason: extraType === 'penalty' && penaltyReason ? penaltyReason : undefined,
    }),
    [
      inn.inningsNumber,
      effectiveStrikerId,
      effectiveNonStrikerId,
      effectiveBowlerId,
      runsOffBat,
      extraType,
      extraRuns,
      noballExtraKind,
      wicketType,
      dismissedPlayerId,
      fielderId,
      shotZone,
      crossingsCompleted,
      incomingBatterId,
      penaltyReason,
    ]
  );

  const validation = useMemo(
    () =>
      validateDeliveryEvent(
        {
          extraType,
          extraRuns,
          runsOffBat,
          wicketType,
          dismissedPlayerId,
          fielderId: fielderId || null,
          bowlerId: effectiveBowlerId,
          strikerId: effectiveStrikerId,
          nonStrikerId: effectiveNonStrikerId,
          noballExtraKind,
        },
        inn
      ),
    [
      extraType,
      extraRuns,
      runsOffBat,
      wicketType,
      dismissedPlayerId,
      fielderId,
      effectiveBowlerId,
      effectiveStrikerId,
      effectiveNonStrikerId,
      noballExtraKind,
      inn,
    ]
  );

  const previewCode = formatBallCode({
    eventId: 'preview',
    matchId: match.config.matchId,
    innings: inn.inningsNumber,
    over: inn.nextOver,
    ballInOver: inn.nextBallInOver,
    strikerId: effectiveStrikerId,
    nonStrikerId: effectiveNonStrikerId,
    bowlerId: effectiveBowlerId,
    runsOffBat,
    extraType,
    extraRuns,
    isLegalDelivery: isLegalDeliveryForEvent(extraType, wicketType, match.config.rules),
    wicketType,
    dismissedPlayerId,
    fielderId: fielderId || null,
    shotZone,
    timestamp: new Date().toISOString(),
    noballExtraKind: extraType === 'noball' ? noballExtraKind : undefined,
  });

  const handleCommit = () => {
    if (!validation.valid && !allowOverrideCommit) return;
    if (inn.isComplete) return;
    onRecordDelivery(previewPayload);
    setRunsOffBat(0);
    setExtraType('none');
    setExtraRuns(0);
    setNoballExtraKind('none');
    setWicketType('none');
    setDismissedEnd('striker');
    setFielderId('');
    setCrossingsCompleted(false);
    setIncomingBatterId('');
    setShotZone(null);
    setPenaltyReason('');
    setAllowOverrideCommit(false);
  };

  const quickCommit = (patch: Partial<RecordDeliveryPayload>) => {
    if (inn.isComplete) return;
    onRecordDelivery({
      innings: inn.inningsNumber,
      strikerId: effectiveStrikerId,
      nonStrikerId: effectiveNonStrikerId,
      bowlerId: effectiveBowlerId,
      runsOffBat: 0,
      extraType: 'none',
      extraRuns: 0,
      wicketType: 'none',
      ...patch,
    });
  };

  const strikerStats = inn.batters.find((b) => b.playerId === effectiveStrikerId);
  const nonStrikerStats = inn.batters.find((b) => b.playerId === effectiveNonStrikerId);
  const currentBowlerStats = inn.bowlers.find((b) => b.playerId === effectiveBowlerId);
  const lastBall = inn.ballSummaries[inn.ballSummaries.length - 1] ?? null;
  const dismissalMeta = DISMISSAL_META[wicketType];

  const derivedStateSnapshot = useMemo(
    () => ({
      innings: inn.inningsNumber,
      score: `${inn.runs}/${inn.wickets}`,
      overs: inn.oversDisplay,
      remainingBalls: inn.remainingBalls,
      crr: inn.currentRunRate,
      target: inn.target,
      rrr: inn.requiredRunRate,
      isFreeHit: inn.isFreeHit,
      powerplay: inn.activePowerplay?.label ?? null,
      nextBall: `${inn.nextOver}.${inn.nextBallInOver}`,
      strikerId: inn.strikerId,
      nonStrikerId: inn.nonStrikerId,
      currentBowlerId: inn.currentBowlerId,
      requiresBowlerChange: inn.requiresBowlerChange,
      extras: inn.extras,
      activePartnership: inn.activePartnership
        ? `${inn.activePartnership.runs} (${inn.activePartnership.balls})`
        : null,
      status: match.status,
      warnings: match.allWarnings.length,
    }),
    [inn, match.status, match.allWarnings.length]
  );

  return (
    <div className="max-w-[1440px] w-full min-w-0 mx-auto px-3 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pb-24 md:pb-12">
      <div className="lg:col-span-7 min-w-0 flex flex-col gap-5">
        {inn.isComplete && (
          <div className="scoresheet-card !border-[#0095D9]/50 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[#EFF6FF]">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1E293B]">
                {match.canStartSecondInnings
                  ? 'First innings complete'
                  : match.canStartSuperOver
                    ? 'Match tied — Super Over ready'
                    : match.status === 'super_over_break'
                      ? `Super Over ${inn.superOverRound} first half complete`
                      : 'Match complete'}
              </h2>
              <p className="text-sm text-[#475569] mt-0.5">{match.resultText}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {(match.canStartSecondInnings || match.status === 'super_over_break') && (
                <button
                  type="button"
                  onClick={onStartSecondInnings}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#184285] rounded-lg hover:bg-[#256BB2] transition-colors cursor-pointer"
                >
                  {match.status === 'super_over_break'
                    ? 'Start Super Over Chase'
                    : 'Start 2nd Innings'}
                </button>
              )}
              {match.canStartSuperOver && (
                <button
                  type="button"
                  onClick={onStartSuperOver}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#E14B5A] rounded-lg hover:bg-[#DC2626] transition-colors cursor-pointer"
                >
                  Start Super Over
                </button>
              )}
            </div>
          </div>
        )}

        <div className="scoresheet-card p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#1E293B]">
                Engine Test Harness
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Next ball:{' '}
                <span className="font-mono tabular-nums font-bold text-[#184285]">
                  {inn.nextOver}.{inn.nextBallInOver}
                </span>
                {inn.isFreeHit && (
                  <span className="ml-2 font-bold text-amber-700">· Free Hit</span>
                )}
                {inn.requiresBowlerChange && (
                  <span className="ml-2 font-bold text-[#0095D9]">
                    · New over — select bowler
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onSwapStrike}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[#1E293B] hover:border-[#184285] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#0095D9]" />
              Swap Strike
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-[#E2E8F0]">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[#64748B]">Striker *</span>
              <select
                value={effectiveStrikerId}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === effectiveNonStrikerId) onSwapStrike();
                  else onSelectBatters(next, effectiveNonStrikerId);
                }}
                className="h-9 px-2.5 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
              >
                {inn.battingTeam.players.map((p) => {
                  const st = inn.batters.find((b) => b.playerId === p.id);
                  const disabled = st?.status === 'out' && p.id !== effectiveStrikerId;
                  return (
                    <option key={p.id} value={p.id} disabled={disabled}>
                      {p.shortName} ({st?.runs ?? 0}*) {disabled ? '— out' : ''}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[#64748B]">Non-Striker</span>
              <select
                value={effectiveNonStrikerId}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === effectiveStrikerId) onSwapStrike();
                  else onSelectBatters(effectiveStrikerId, next);
                }}
                className="h-9 px-2.5 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
              >
                {inn.battingTeam.players.map((p) => {
                  const st = inn.batters.find((b) => b.playerId === p.id);
                  const disabled = st?.status === 'out' && p.id !== effectiveNonStrikerId;
                  return (
                    <option key={p.id} value={p.id} disabled={disabled}>
                      {p.shortName} ({st?.runs ?? 0}) {disabled ? '— out' : ''}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[#64748B]">
                Bowler{' '}
                {currentBowlerStats
                  ? `· ${currentBowlerStats.oversDisplay}/${inn.maxOversPerBowler} ov`
                  : ''}
              </span>
              <select
                value={effectiveBowlerId}
                onChange={(e) => onSelectBowler(e.target.value)}
                className={`h-9 px-2.5 text-xs font-semibold bg-[#F8FAFC] border rounded-lg text-[#1E293B] ${
                  inn.requiresBowlerChange ? 'border-[#0095D9]' : 'border-[#CBD5E1]'
                }`}
              >
                {inn.bowlers.map((bw) => (
                  <option key={bw.playerId} value={bw.playerId}>
                    {bw.player.shortName} ({bw.oversDisplay}–{bw.runsConceded}–{bw.wickets})
                    {!bw.canBowlNextOver ? ` · ${bw.ineligibleReason}` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="pt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1E293B]">Runs off Bat</span>
                {(extraType === 'wide' ||
                  extraType === 'bye' ||
                  extraType === 'legbye' ||
                  extraType === 'penalty') && (
                  <span className="text-[11px] text-[#64748B]">
                    Disabled during {extraType === 'penalty' ? 'penalty runs' : extraType}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-6 gap-2">
                {RUN_OPTIONS.map((r) => {
                  const disabled =
                    extraType === 'wide' ||
                    extraType === 'bye' ||
                    extraType === 'legbye' ||
                    extraType === 'penalty';
                  const active = !disabled && runsOffBat === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={disabled}
                      onClick={() => setRunsOffBat(r)}
                      className={`h-11 font-mono tabular-nums text-sm font-bold rounded-lg border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        active
                          ? r === 4 || r === 6
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-[#184285] text-white border-[#184285]'
                          : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[#1E293B]">Extras</span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {EXTRA_OPTIONS.map((opt) => {
                  const active = extraType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleExtraTypeChange(opt.id)}
                      className={`h-9 px-2 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {extraType !== 'none' && (
                <div className="mt-1 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-xs text-[#1E293B] font-medium">
                    <span>
                      {extraType === 'wide'
                        ? 'Total Wide Runs (1 + ran)'
                        : extraType === 'noball'
                          ? 'NB Extra Runs (1 + B/LB)'
                          : extraType === 'penalty'
                            ? 'Penalty Runs'
                            : `${extraType === 'bye' ? 'Bye' : 'Leg-Bye'} Runs`}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={extraRuns}
                      onChange={(e) =>
                        setExtraRuns(Math.max(0, parseInt(e.target.value || '0', 10)))
                      }
                      className="w-16 h-8 px-2 font-mono tabular-nums text-xs bg-white border border-[#CBD5E1] rounded text-[#1E293B]"
                    />
                  </label>

                  {extraType === 'noball' && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[#64748B]">Extra kind:</span>
                      {(['none', 'bye', 'legbye'] as NoballExtraKind[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setNoballExtraKind(k)}
                          className={`px-2 py-1 text-[11px] font-bold rounded border cursor-pointer ${
                            noballExtraKind === k
                              ? 'bg-[#184285] text-white border-[#184285]'
                              : 'bg-white text-[#475569] border-[#CBD5E1]'
                          }`}
                        >
                          {k === 'none' ? 'Bat / NB only' : k === 'bye' ? 'Byes' : 'Leg-Byes'}
                        </button>
                      ))}
                    </div>
                  )}

                  {extraType === 'penalty' && (
                    <input
                      type="text"
                      placeholder="Reason (e.g. ball hit helmet)"
                      value={penaltyReason}
                      onChange={(e) => setPenaltyReason(e.target.value)}
                      className="flex-1 min-w-[180px] h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded text-[#1E293B]"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1E293B]">
                  Wicket / Dismissal
                </span>
                {wicketType !== 'none' && (
                  <span className="text-[11px] text-[#64748B]">
                    {dismissalMeta.creditedToBowler
                      ? 'Credited to bowler'
                      : 'Not credited to bowler'}{' '}
                    ·{' '}
                    {dismissalMeta.countsAsTeamWicket
                      ? 'Team wicket +1'
                      : 'No team wicket'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                <button
                  type="button"
                  onClick={() => setWicketType('none')}
                  className={`h-8 px-2 text-xs font-bold rounded-lg border cursor-pointer ${
                    wicketType === 'none'
                      ? 'bg-[#184285] text-white border-[#184285]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                  }`}
                >
                  None
                </button>
                {ALL_DISMISSAL_TYPES.map((dt) => {
                  const active = wicketType === dt;
                  const meta = DISMISSAL_META[dt];
                  const blockedOnFreeHit = inn.isFreeHit && !meta.allowedOnFreeHit;
                  return (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => setWicketType(dt)}
                      title={blockedOnFreeHit ? 'Disallowed on Free Hit' : meta.label}
                      className={`h-8 px-1.5 text-[11px] font-semibold rounded-lg border transition-colors truncate cursor-pointer ${
                        active
                          ? 'bg-[#E14B5A] text-white border-[#E14B5A]'
                          : blockedOnFreeHit
                            ? 'bg-[#F4F6F9] text-[#94A3B8] border-[#E2E8F0] line-through'
                            : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#E14B5A]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>

              {wicketType !== 'none' && (
                <div className="mt-1 p-3 bg-rose-50 border border-rose-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-rose-900">
                      Dismissed Batter
                    </span>
                    <select
                      value={dismissedEnd}
                      disabled={!dismissalMeta.canDismissNonStriker}
                      onChange={(e) =>
                        setDismissedEnd(e.target.value as 'striker' | 'non_striker')
                      }
                      className="h-8 px-2 text-xs bg-white border border-rose-200 rounded text-[#1E293B] disabled:opacity-50"
                    >
                      <option value="striker">
                        Striker ({strikerStats?.player.shortName ?? '—'})
                      </option>
                      {dismissalMeta.canDismissNonStriker && (
                        <option value="non_striker">
                          Non-Striker ({nonStrikerStats?.player.shortName ?? '—'})
                        </option>
                      )}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-rose-900">
                      Fielder {wicketType === 'stumped' ? '(Keeper)' : '(Optional)'}
                    </span>
                    <select
                      value={fielderId}
                      onChange={(e) => setFielderId(e.target.value)}
                      className="h-8 px-2 text-xs bg-white border border-rose-200 rounded text-[#1E293B]"
                    >
                      <option value="">None / Unassisted</option>
                      {inn.bowlingTeam.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortName} {p.role === 'keeper' ? '(wk)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-rose-900">
                      Incoming Batter
                    </span>
                    <select
                      value={incomingBatterId}
                      onChange={(e) => setIncomingBatterId(e.target.value)}
                      className="h-8 px-2 text-xs bg-white border border-rose-200 rounded text-[#1E293B]"
                    >
                      <option value="">Auto (next in order)</option>
                      {inn.availableBatters.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortName}
                        </option>
                      ))}
                    </select>
                  </label>

                  {dismissalMeta.supportsCrossing && (
                    <label className="sm:col-span-3 flex items-center gap-2 text-xs text-rose-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={crossingsCompleted}
                        onChange={(e) => setCrossingsCompleted(e.target.checked)}
                        className="accent-[#184285]"
                      />
                      <span>Batters crossed before dismissal</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[#E2E8F0]">
              <ShotZoneWheel value={shotZone} onChange={setShotZone} />
            </div>

            {(validation.errors.length > 0 || validation.warnings.length > 0) && (
              <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 flex flex-col gap-1.5">
                {validation.errors.map((err, i) => (
                  <div key={`e_${i}`} className="flex items-start gap-2 text-xs text-rose-700 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#E14B5A]" />
                    <span>{err}</span>
                  </div>
                ))}
                {validation.warnings.map((w, i) => (
                  <div key={`w_${i}`} className="flex items-start gap-2 text-xs text-amber-800 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
                    <span>{w}</span>
                  </div>
                ))}
                {validation.errors.length > 0 && !inn.isComplete && (
                  <label className="mt-1 flex items-center gap-2 text-[11px] font-semibold text-[#1E293B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowOverrideCommit}
                      onChange={(e) => setAllowOverrideCommit(e.target.checked)}
                      className="accent-amber-600"
                    />
                    <span>Allow committing illegal event for rule-warning verification</span>
                  </label>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
              <div className="flex items-center gap-2.5 text-xs text-[#475569]">
                <span className="font-mono tabular-nums font-bold px-2.5 py-1 rounded border border-[#CBD5E1] bg-[#F8FAFC] text-[#184285]">
                  {previewCode}
                </span>
                <span>
                  {isLegalDeliveryForEvent(extraType, wicketType, match.config.rules)
                    ? 'Legal delivery (advances over)'
                    : 'Non-legal event (re-bowled)'}
                </span>
              </div>
              <button
                type="button"
                disabled={inn.isComplete || (!validation.valid && !allowOverrideCommit)}
                onClick={handleCommit}
                className="px-5 py-2.5 text-sm font-bold text-white bg-[#184285] rounded-xl hover:bg-[#256BB2] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                Commit Delivery
              </button>
            </div>
          </div>
        </div>

        <div className="scoresheet-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#1E293B]">
              Quick Edge-Case Triggers
            </h3>
            <span className="text-[11px] text-[#64748B]">One-click test deliveries</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              ['Dot (0)', { runsOffBat: 0 }],
              ['Single (1)', { runsOffBat: 1, shotZone: 'mid_on' as ShotZone }],
              ['Four (4)', { runsOffBat: 4, shotZone: 'cover' as ShotZone }],
              ['Six (6)', { runsOffBat: 6, shotZone: 'straight' as ShotZone }],
              ['Wd (1)', { extraType: 'wide' as ExtraType, extraRuns: 1 }],
              ['Wd + 2 ran', { extraType: 'wide' as ExtraType, extraRuns: 3 }],
              [
                'NB + 4',
                {
                  extraType: 'noball' as ExtraType,
                  extraRuns: 1,
                  runsOffBat: 4,
                  shotZone: 'extra_cover' as ShotZone,
                },
              ],
              [
                'NB + 2B',
                {
                  extraType: 'noball' as ExtraType,
                  extraRuns: 3,
                  noballExtraKind: 'bye' as NoballExtraKind,
                },
              ],
              ['2 Byes', { extraType: 'bye' as ExtraType, extraRuns: 2 }],
              ['1 Leg-Bye', { extraType: 'legbye' as ExtraType, extraRuns: 1 }],
              [
                'Penalty +5',
                {
                  extraType: 'penalty' as ExtraType,
                  extraRuns: 5,
                  penaltyReason: 'Penalty awarded',
                },
              ],
            ].map(([label, patch]) => (
              <button
                key={label as string}
                type="button"
                disabled={inn.isComplete}
                onClick={() => quickCommit(patch as Partial<RecordDeliveryPayload>)}
                className="px-3 py-1.5 text-xs font-mono font-semibold bg-[#F8FAFC] text-[#1E293B] border border-[#CBD5E1] rounded-lg hover:border-[#0095D9] cursor-pointer disabled:opacity-40"
              >
                {label as string}
              </button>
            ))}
            <button
              type="button"
              disabled={inn.isComplete}
              onClick={() => onCompleteOver(effectiveBowlerId)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-[#184285] text-white rounded-lg hover:bg-[#256BB2] cursor-pointer disabled:opacity-40"
            >
              <FastForward className="w-3 h-3" />
              Complete Over
            </button>
          </div>
        </div>
      </div>

      {/* Right 5 cols: Inspector */}
      <div className="lg:col-span-5 min-w-0 flex flex-col gap-5">
        <div className="scoresheet-card overflow-hidden">
          <div className="px-5 py-3.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#1E293B]">
              At the Crease
            </h3>
            {inn.activePartnership && (
              <span className="text-xs font-mono tabular-nums text-[#475569]">
                P’ship <strong className="text-[#184285]">{inn.activePartnership.runs}</strong> (
                {inn.activePartnership.balls})
              </span>
            )}
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                <th className="py-2 pl-5 text-left font-bold">Batter</th>
                <th className="py-2 px-2 text-right font-bold">R</th>
                <th className="py-2 px-2 text-right font-bold">B</th>
                <th className="py-2 px-2 text-right font-bold">4s</th>
                <th className="py-2 px-2 text-right font-bold">6s</th>
                <th className="py-2 pr-5 text-right font-bold">SR</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums divide-y divide-[#E2E8F0]">
              {[strikerStats, nonStrikerStats].map((b, i) =>
                b ? (
                  <tr key={`${b.playerId}_${i}`} className="odd:bg-white even:bg-[#F8FAFC]/70 hover:bg-[#EFF6FF]/60">
                    <td className="py-2.5 pl-5 font-sans font-semibold text-[#1E293B]">
                      {b.player.name}
                      {b.isOnStrike && (
                        <span className="ml-1 text-[#0095D9] font-extrabold">*</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-[#1E293B]">
                      {b.runs}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#475569]">{b.balls}</td>
                    <td className="py-2.5 px-2 text-right text-[#475569]">{b.fours}</td>
                    <td className="py-2.5 px-2 text-right text-[#475569]">{b.sixes}</td>
                    <td className="py-2.5 pr-5 text-right text-[#475569]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ) : null
              )}
            </tbody>
          </table>
        </div>

        <div className="scoresheet-card overflow-hidden">
          <div className="px-5 py-3.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#1E293B]">
              Over Summary
            </h3>
            <button
              type="button"
              onClick={onInspectOverEvents}
              className="text-xs font-bold text-[#184285] hover:text-[#0095D9] hover:underline cursor-pointer"
            >
              Open Event Log
            </button>
          </div>
          {inn.overs.length === 0 ? (
            <div className="px-5 py-7 text-xs text-[#64748B] text-center flex flex-col items-center gap-2">
              <SahirEmblem className="w-6 h-6 opacity-40" />
              <span>No deliveries recorded in this innings yet.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] max-h-56 overflow-y-auto modal-scroll">
              {[...inn.overs].reverse().map((ov) => (
                <div key={ov.overNumber} className="px-5 py-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1E293B]">
                      Over {ov.displayOver} · {ov.bowlerName}
                      {ov.isMaiden && (
                        <span className="ml-1.5 font-mono text-[10px] font-bold text-[#0095D9]">
                          MAIDEN
                        </span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-[#475569] font-semibold">
                      {ov.runsInOver}r · {ov.teamScoreAtEnd}/{ov.teamWicketsAtEnd}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    {ov.balls.map((b) => (
                      <span
                        key={b.event.eventId}
                        title={b.commentary}
                        className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums border rounded ${ballToneClass(
                          b.code,
                          b.isWicket,
                          b.isBoundary,
                          b.isExtra
                        )}`}
                      >
                        {b.code}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="scoresheet-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowJsonInspector((v) => !v)}
            className="w-full px-5 py-3.5 bg-[#ECEFF3] flex items-center justify-between text-left hover:bg-[#E2E8F0]/70 transition-colors cursor-pointer"
          >
            <span className="font-display text-sm font-bold text-[#1E293B]">
              Event &amp; State Inspector
            </span>
            {showJsonInspector ? (
              <ChevronUp className="w-4 h-4 text-[#64748B]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#64748B]" />
            )}
          </button>

          {showJsonInspector && (
            <div className="border-t border-[#E2E8F0]">
              <div className="px-5 py-2 flex items-center gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <button
                  type="button"
                  onClick={() => setInspectorTab('event')}
                  className={`px-2.5 py-1 text-xs font-bold rounded cursor-pointer ${
                    inspectorTab === 'event'
                      ? 'bg-[#184285] text-white'
                      : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  Last DeliveryEvent
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('state')}
                  className={`px-2.5 py-1 text-xs font-bold rounded cursor-pointer ${
                    inspectorTab === 'state'
                      ? 'bg-[#184285] text-white'
                      : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  Derived State
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono leading-relaxed text-[#1E293B] bg-white overflow-x-auto max-h-64 overflow-y-auto modal-scroll">
                {JSON.stringify(
                  inspectorTab === 'event'
                    ? lastBall?.event ?? previewPayload
                    : derivedStateSnapshot,
                  null,
                  2
                )}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
