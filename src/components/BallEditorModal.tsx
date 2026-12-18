import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  getInningsStateAtIndex,
  getResolvedMatchRules,
  getTeamsForInnings,
  validateDeliveryEvent,
} from '../engine/cricketEngine';
import {
  ALL_DISMISSAL_TYPES,
  DISMISSAL_META,
  getShotZoneLabel,
  inferShotBoundaryType,
  inferShotDistance,
} from '../engine/formats';
import { getPlayerRoleTags } from '../engine/seed';
import { RecordDeliveryPayload } from '../engine/store';
import {
  DeliveryEvent,
  DismissalType,
  ExtraType,
  MatchConfig,
  NoballExtraKind,
  ShotDistance,
  ShotZone,
} from '../engine/types';
import { ShotZoneWheel } from './ShotZoneWheel';

export type ScoreTypeOption =
  | 'none'
  | 'wide'
  | 'noball'
  | 'bye'
  | 'legbye'
  | 'penalty';

const SCORE_TYPES: { id: ScoreTypeOption; label: string }[] = [
  { id: 'none', label: 'Runs' },
  { id: 'wide', label: 'Wide' },
  { id: 'noball', label: 'No Ball' },
  { id: 'bye', label: 'Bye' },
  { id: 'legbye', label: 'Leg Bye' },
  { id: 'penalty', label: 'Penalty' },
];

interface BallEditorModalProps {
  mode: 'edit' | 'insert';
  config: MatchConfig;
  allEvents: DeliveryEvent[];
  inningsNumber: number;
  editingEvent?: DeliveryEvent | null;
  initialInsertIndex?: number;
  anchorLabel?: string;
  onClose: () => void;
  onSaveEdit: (params: {
    eventId: string;
    patch: Partial<DeliveryEvent>;
    moveToInningsIndex?: number;
  }) => void;
  onInsert: (params: {
    innings: number;
    insertAtInningsIndex: number;
    payload: Omit<RecordDeliveryPayload, 'innings'>;
  }) => void;
  onDelete?: (eventId: string) => void;
}

export const BallEditorModal: React.FC<BallEditorModalProps> = ({
  mode,
  config,
  allEvents,
  inningsNumber,
  editingEvent,
  initialInsertIndex,
  anchorLabel,
  onClose,
  onSaveEdit,
  onInsert,
  onDelete,
}) => {
  const innEvents = useMemo(
    () => allEvents.filter((e) => e.innings === inningsNumber),
    [allEvents, inningsNumber]
  );

  const originalInningsIndex = useMemo(() => {
    if (mode !== 'edit' || !editingEvent) return 0;
    const idx = innEvents.findIndex((e) => e.eventId === editingEvent.eventId);
    return idx >= 0 ? idx : 0;
  }, [mode, editingEvent, innEvents]);

  const initialPos =
    mode === 'edit'
      ? originalInningsIndex
      : Math.max(0, Math.min(initialInsertIndex ?? innEvents.length, innEvents.length));

  const [positionIndex, setPositionIndex] = useState<number>(initialPos);

  const slotPreState = useMemo(() => {
    if (mode === 'insert') {
      return getInningsStateAtIndex(config, allEvents, inningsNumber, positionIndex);
    }
    const withoutSelf = editingEvent
      ? allEvents.filter((e) => e.eventId !== editingEvent.eventId)
      : allEvents;
    return getInningsStateAtIndex(config, withoutSelf, inningsNumber, positionIndex);
  }, [mode, config, allEvents, inningsNumber, positionIndex, editingEvent]);

  const teams = useMemo(
    () => getTeamsForInnings(config, inningsNumber),
    [config, inningsNumber]
  );

  const rules = useMemo(() => getResolvedMatchRules(config), [config]);
  const isSlotFinalOver = slotPreState.nextOver + 1 >= slotPreState.totalOversAllowed;
  const wideBase = isSlotFinalOver ? rules.wideFinalOverValue : rules.wideValue;
  const nbBase = isSlotFinalOver ? rules.noballFinalOverValue : rules.noballValue;

  // Initial values
  const initScoreType: ScoreTypeOption =
    mode === 'edit' && editingEvent ? editingEvent.extraType : 'none';
  const initNbKind: NoballExtraKind =
    mode === 'edit' && editingEvent ? editingEvent.noballExtraKind ?? 'none' : 'none';

  const getInitialRunsValue = (): number => {
    if (mode !== 'edit' || !editingEvent) return 0;
    const initFinalOver = editingEvent.over + 1 >= slotPreState.totalOversAllowed;
    const initWideBase = initFinalOver ? rules.wideFinalOverValue : rules.wideValue;
    const initNbBase = initFinalOver ? rules.noballFinalOverValue : rules.noballValue;
    if (editingEvent.extraType === 'none') return editingEvent.runsOffBat;
    if (editingEvent.extraType === 'wide') return Math.max(0, editingEvent.extraRuns - initWideBase);
    if (editingEvent.extraType === 'noball') {
      if ((editingEvent.noballExtraKind ?? 'none') !== 'none') {
        return Math.max(0, editingEvent.extraRuns - initNbBase);
      }
      return editingEvent.runsOffBat;
    }
    return Math.max(1, editingEvent.extraRuns);
  };

  const [scoreType, setScoreType] = useState<ScoreTypeOption>(initScoreType);
  const [nbKind, setNbKind] = useState<NoballExtraKind>(initNbKind);
  const [runsValue, setRunsValue] = useState<number>(getInitialRunsValue);
  const [isAllRun, setIsAllRun] = useState<boolean>(
    mode === 'edit' && editingEvent ? Boolean(editingEvent.isAllRun) : false
  );
  const [strikerId, setStrikerId] = useState<string>(
    mode === 'edit' && editingEvent
      ? editingEvent.strikerId
      : slotPreState.strikerId ?? teams.battingTeam.players[0]?.id ?? ''
  );
  const [bowlerId, setBowlerId] = useState<string>(
    mode === 'edit' && editingEvent
      ? editingEvent.bowlerId
      : slotPreState.currentBowlerId ??
          slotPreState.eligibleBowlers[0]?.playerId ??
          teams.bowlingTeam.players[teams.bowlingTeam.players.length - 1]?.id ??
          ''
  );
  const [hasManualPlayerPick, setHasManualPlayerPick] = useState<boolean>(mode === 'edit');
  const [shotZone, setShotZone] = useState<ShotZone | null>(
    mode === 'edit' && editingEvent ? editingEvent.shotZone : null
  );
  const [shotDistance, setShotDistance] = useState<ShotDistance | null>(
    mode === 'edit' && editingEvent ? editingEvent.shotDistance ?? null : null
  );
  const [showZonePicker, setShowZonePicker] = useState<boolean>(
    mode === 'edit' && Boolean(editingEvent?.shotZone)
  );

  // Wicket state
  const [wicketType, setWicketType] = useState<DismissalType>(
    mode === 'edit' && editingEvent ? editingEvent.wicketType : 'none'
  );
  const [dismissedPlayerId, setDismissedPlayerId] = useState<string>(
    mode === 'edit' && editingEvent
      ? editingEvent.dismissedPlayerId ?? editingEvent.strikerId
      : slotPreState.strikerId ?? teams.battingTeam.players[0]?.id ?? ''
  );
  const [fielderId, setFielderId] = useState<string>(
    mode === 'edit' && editingEvent ? editingEvent.fielderId ?? '' : ''
  );
  const [incomingBatterId, setIncomingBatterId] = useState<string>(
    mode === 'edit' && editingEvent ? editingEvent.incomingBatterId ?? '' : ''
  );
  const [crossingsCompleted, setCrossingsCompleted] = useState<boolean>(
    mode === 'edit' && editingEvent ? Boolean(editingEvent.crossingsCompleted) : false
  );
  const [penaltyReason, setPenaltyReason] = useState<string>(
    mode === 'edit' && editingEvent ? editingEvent.penaltyReason ?? '' : ''
  );
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);

  const handleStepPosition = (delta: number) => {
    const maxPos = mode === 'edit' ? Math.max(0, innEvents.length - 1) : innEvents.length;
    const nextPos = Math.max(0, Math.min(maxPos, positionIndex + delta));
    setPositionIndex(nextPos);
    if (mode === 'insert' && !hasManualPlayerPick) {
      const nextPre = getInningsStateAtIndex(config, allEvents, inningsNumber, nextPos);
      if (nextPre.strikerId) setStrikerId(nextPre.strikerId);
      const nextBowler =
        nextPre.requiresBowlerChange
          ? nextPre.eligibleBowlers[0]?.playerId ?? nextPre.currentBowlerId
          : nextPre.currentBowlerId;
      if (nextBowler) setBowlerId(nextBowler);
    }
  };

  const handleScoreTypeChange = (next: ScoreTypeOption) => {
    setScoreType(next);
    if (next === 'bye' || next === 'legbye') {
      setRunsValue((v) => Math.max(1, v));
    } else if (next === 'penalty') {
      setRunsValue((v) => (v === 0 ? 5 : Math.max(1, v)));
    } else if (next === 'wide' || next === 'noball') {
      setRunsValue((v) => Math.max(0, v));
    }
  };

  const minRuns = scoreType === 'bye' || scoreType === 'legbye' || scoreType === 'penalty' ? 1 : 0;
  const maxRuns = scoreType === 'penalty' ? 20 : 10;

  const runsLabel =
    scoreType === 'none'
      ? 'Runs off Bat'
      : scoreType === 'wide'
        ? `Additional Runs Ran (+${wideBase} Wd)`
        : scoreType === 'noball'
          ? nbKind === 'none'
            ? `Runs off Bat (+${nbBase} NB)`
            : `${nbKind === 'bye' ? 'Byes' : 'Leg-Byes'} (+${nbBase} NB)`
          : scoreType === 'bye'
            ? 'Bye Runs'
            : scoreType === 'legbye'
              ? 'Leg-Bye Runs'
              : 'Penalty Runs';

  const totalBallRuns =
    scoreType === 'wide'
      ? wideBase + runsValue
      : scoreType === 'noball'
        ? nbBase + runsValue
        : runsValue;

  const nonStrikerId = useMemo(() => {
    if (mode === 'edit' && editingEvent) {
      if (strikerId !== editingEvent.nonStrikerId) return editingEvent.nonStrikerId;
      return editingEvent.strikerId !== strikerId
        ? editingEvent.strikerId
        : teams.battingTeam.players.find((p) => p.id !== strikerId)?.id ?? '';
    }
    if (slotPreState.nonStrikerId && slotPreState.nonStrikerId !== strikerId) {
      return slotPreState.nonStrikerId;
    }
    if (slotPreState.strikerId && slotPreState.strikerId !== strikerId) {
      return slotPreState.strikerId;
    }
    return teams.battingTeam.players.find((p) => p.id !== strikerId)?.id ?? '';
  }, [mode, editingEvent, strikerId, slotPreState, teams.battingTeam.players]);

  const previewOverLabel = `${slotPreState.nextOver}.${slotPreState.nextBallInOver}`;

  const previewStrikerName =
    teams.battingTeam.players.find((p) => p.id === strikerId)?.shortName ?? 'Batter';
  const previewBowlerName =
    teams.bowlingTeam.players.find((p) => p.id === bowlerId)?.shortName ?? 'Bowler';

  const buildPayloadFields = () => {
    const extraType: ExtraType = scoreType;
    let runsOffBat = 0;
    let extraRuns = 0;
    let noballExtraKind: NoballExtraKind | undefined = undefined;

    if (extraType === 'none') {
      runsOffBat = Math.max(0, runsValue);
    } else if (extraType === 'wide') {
      extraRuns = wideBase + Math.max(0, runsValue);
    } else if (extraType === 'noball') {
      noballExtraKind = nbKind;
      if (nbKind === 'none') {
        runsOffBat = Math.max(0, runsValue);
        extraRuns = nbBase;
      } else {
        runsOffBat = 0;
        extraRuns = nbBase + Math.max(0, runsValue);
      }
    } else {
      extraRuns = Math.max(1, runsValue);
    }

    const activeDismissedId =
      wicketType === 'none'
        ? null
        : DISMISSAL_META[wicketType].canDismissNonStriker
          ? dismissedPlayerId || strikerId
          : strikerId;

    return {
      strikerId,
      nonStrikerId,
      bowlerId,
      runsOffBat,
      extraType,
      extraRuns,
      noballExtraKind,
      wicketType,
      dismissedPlayerId: activeDismissedId,
      fielderId: wicketType === 'none' || !fielderId ? null : fielderId,
      shotZone: shotZone ?? null,
      shotDistance: shotZone
        ? shotDistance ?? inferShotDistance(runsOffBat, extraType === 'none' ? isAllRun : false)
        : null,
      boundaryType: shotZone
        ? inferShotBoundaryType(runsOffBat, extraType === 'none' ? isAllRun : false)
        : null,
      crossingsCompleted:
        wicketType !== 'none' && DISMISSAL_META[wicketType].supportsCrossing
          ? crossingsCompleted
          : undefined,
      incomingBatterId: wicketType === 'none' || !incomingBatterId ? undefined : incomingBatterId,
      penaltyReason: extraType === 'penalty' ? penaltyReason.trim() || undefined : undefined,
      isAllRun: extraType === 'none' ? isAllRun || undefined : undefined,
    };
  };

  const liveValidation = (() => {
    const fields = buildPayloadFields();
    const checkState =
      mode === 'edit' ? { ...slotPreState, isComplete: false } : slotPreState;
    return validateDeliveryEvent(
      {
        extraType: fields.extraType,
        extraRuns: fields.extraRuns,
        runsOffBat: fields.runsOffBat,
        wicketType: fields.wicketType,
        dismissedPlayerId: fields.dismissedPlayerId,
        fielderId: fields.fielderId,
        bowlerId: fields.bowlerId,
        strikerId: fields.strikerId,
        nonStrikerId: fields.nonStrikerId,
        noballExtraKind: fields.noballExtraKind,
      },
      checkState
    );
  })();

  const hasHardStructuralError = !strikerId || !nonStrikerId || strikerId === nonStrikerId;

  const handleDone = () => {
    if (hasHardStructuralError) return;
    const fields = buildPayloadFields();
    if (mode === 'edit' && editingEvent) {
      onSaveEdit({
        eventId: editingEvent.eventId,
        patch: fields,
        moveToInningsIndex:
          positionIndex !== originalInningsIndex ? positionIndex : undefined,
      });
    } else {
      onInsert({
        innings: inningsNumber,
        insertAtInningsIndex: positionIndex,
        payload: fields,
      });
    }
    onClose();
  };

  const wktMeta = DISMISSAL_META[wicketType];

  const activeOtherBatterId =
    (dismissedPlayerId || strikerId) === strikerId ? nonStrikerId : strikerId;

  const availableIncomingBatters = teams.battingTeam.players.filter((p) => {
    if (p.id === (dismissedPlayerId || strikerId)) return false;
    if (p.id === activeOtherBatterId) return false;
    if (p.id === incomingBatterId) return true;
    const st = slotPreState.batters.find((b) => b.playerId === p.id);
    if (!st) return true;
    return st.status === 'yet_to_bat' || st.status === 'retired_hurt';
  });

  const wicketkeeperDefault = teams.bowlingTeam.players.find(
    (p) => p.id === teams.bowlingTeam.wicketkeeperId || p.isWicketkeeper || p.role === 'keeper'
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'edit' ? 'Edit Ball' : 'Insert Ball'}
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-[0_24px_60px_-12px_rgba(2,8,20,0.85)] border border-[#9BD2E9]/25 bg-[#F1F5F9] text-slate-900 flex flex-col max-h-[88dvh] min-h-0">
        {/* Royal-Blue Header: Cancel | Edit Ball / Insert Ball | Done */}
        <header className="bg-[#184285] text-[#F8FAFC] px-4 sm:px-5 h-14 shrink-0 flex items-center justify-between border-b border-[#0095D9]/40">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-2 text-sm font-medium text-white/90 hover:text-white cursor-pointer"
          >
            Cancel
          </button>

          <div className="text-center">
            <h2 className="font-display text-base font-bold tracking-tight text-white">
              {mode === 'edit' ? 'Edit Ball' : 'Insert Ball'}
            </h2>
            <p className="text-[11px] font-mono tabular-nums text-[#9BD2E9] leading-none mt-0.5">
              Inn {inningsNumber} · Slot {previewOverLabel}
              {anchorLabel && mode === 'insert' ? ` (${anchorLabel})` : ''}
            </p>
          </div>

          <button
            type="button"
            disabled={hasHardStructuralError}
            onClick={handleDone}
            className="min-h-[40px] px-3 py-1.5 text-sm font-bold text-[#070E1A] bg-[#9BD2E9] hover:bg-white disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
          >
            Done
          </button>
        </header>

        {/* Crisp Light List Body */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] flex flex-col gap-3.5">
          {/* Live Delivery Preview Banner */}
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <span className="font-semibold text-slate-800 truncate block">
                {previewBowlerName} to {previewStrikerName}
              </span>
              <span className="text-[11px] text-slate-500">
                {scoreType === 'none'
                  ? `${runsValue} run${runsValue === 1 ? '' : 's'}${isAllRun ? ' (all run)' : ''}`
                  : `${SCORE_TYPES.find((s) => s.id === scoreType)?.label ?? scoreType} · ${totalBallRuns} run${totalBallRuns === 1 ? '' : 's'}`}
                {wicketType !== 'none' ? ` · ${wktMeta.label}` : ''}
              </span>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded-md bg-[#184285]/10 text-[#184285] shrink-0">
              {previewOverLabel}
            </span>
          </div>

          {/* Group 1: Strike Batter & Bowler */}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            <label className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-slate-800 shrink-0">
                Strike Batter
              </span>
              <select
                value={strikerId}
                onChange={(e) => {
                  setStrikerId(e.target.value);
                  setHasManualPlayerPick(true);
                  if (dismissedPlayerId === strikerId) {
                    setDismissedPlayerId(e.target.value);
                  }
                }}
                className="h-9 min-w-0 max-w-[56%] sm:max-w-[210px] px-2.5 text-sm font-medium text-right text-[#184285] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0095D9]"
              >
                {teams.battingTeam.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortName}
                    {getPlayerRoleTags(teams.battingTeam, p.id)}
                  </option>
                ))}
              </select>
            </label>

            <label className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-slate-800 shrink-0">
                Bowler
              </span>
              <select
                value={bowlerId}
                onChange={(e) => {
                  setBowlerId(e.target.value);
                  setHasManualPlayerPick(true);
                }}
                className="h-9 min-w-0 max-w-[56%] sm:max-w-[210px] px-2.5 text-sm font-medium text-right text-[#184285] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0095D9]"
              >
                {teams.bowlingTeam.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortName}
                    {getPlayerRoleTags(teams.bowlingTeam, p.id)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Group 2: Score Type, Runs Stepper, Ball Number Stepper, All Run */}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            <div className="px-4 py-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">
                  Score Type
                </span>
                <span className="text-xs font-mono font-semibold text-[#184285]">
                  {SCORE_TYPES.find((s) => s.id === scoreType)?.label}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SCORE_TYPES.map((st) => {
                  const active = scoreType === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleScoreTypeChange(st.id)}
                      className={`min-h-[38px] px-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#184285] text-white border-[#184285]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#0095D9]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              {scoreType === 'noball' && (
                <div className="pt-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Additional runs type
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    {(
                      [
                        ['none', 'Bat'],
                        ['bye', 'Bye'],
                        ['legbye', 'Leg Bye'],
                      ] as [NoballExtraKind, string][]
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setNbKind(k)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          nbKind === k
                            ? 'bg-white text-[#184285] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {scoreType === 'penalty' && (
                <div className="pt-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 shrink-0">
                    Penalty reason
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. Ball hit helmet"
                    value={penaltyReason}
                    onChange={(e) => setPenaltyReason(e.target.value)}
                    className="h-8 flex-1 min-w-0 max-w-[56%] sm:max-w-[220px] px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#0095D9]"
                  />
                </div>
              )}
            </div>

            {/* Runs Stepper */}
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">Runs</div>
                <div className="text-[11px] text-slate-500">
                  {runsLabel} · Total {totalBallRuns}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease runs"
                  disabled={runsValue <= minRuns}
                  onClick={() => setRunsValue((v) => Math.max(minRuns, v - 1))}
                  className="w-10 h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center text-slate-800 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center font-mono tabular-nums text-base font-bold text-slate-900">
                  {runsValue}
                </span>
                <button
                  type="button"
                  aria-label="Increase runs"
                  disabled={runsValue >= maxRuns}
                  onClick={() => setRunsValue((v) => Math.min(maxRuns, v + 1))}
                  className="w-10 h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center text-slate-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Ball Number / Delivery Position Stepper */}
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">
                  Ball Number
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                  {mode === 'edit'
                    ? `#${positionIndex + 1} of ${innEvents.length} · Over ${previewOverLabel}`
                    : `Insert at #${positionIndex + 1} of ${innEvents.length + 1} (${previewOverLabel})`}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Move ball earlier"
                  disabled={positionIndex <= 0}
                  onClick={() => handleStepPosition(-1)}
                  className="w-10 h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center text-slate-800 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="min-w-[44px] text-center font-mono tabular-nums text-sm font-bold text-[#184285]">
                  {previewOverLabel}
                </span>
                <button
                  type="button"
                  aria-label="Move ball later"
                  disabled={
                    positionIndex >=
                    (mode === 'edit' ? Math.max(0, innEvents.length - 1) : innEvents.length)
                  }
                  onClick={() => handleStepPosition(1)}
                  className="w-10 h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center text-slate-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* All Run Toggle */}
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">
                  All Run
                </div>
                <div className="text-[11px] text-slate-500">
                  Completed runs without boundary 4s/6s credit
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isAllRun}
                aria-label="All Run"
                onClick={() => setIsAllRun((v) => !v)}
                className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                  isAllRun ? 'bg-[#0095D9]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                    isAllRun ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Shot Zone (Optional 8-Zone Wagon Wheel) */}
            <div className="px-4 py-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-800">
                    Shot Zone (Wagon Wheel)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {shotZone
                      ? `${getShotZoneLabel(shotZone)}${shotDistance ? ` · ${shotDistance}` : ''}`
                      : 'Not specified'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {shotZone && (
                    <button
                      type="button"
                      onClick={() => {
                        setShotZone(null);
                        setShotDistance(null);
                      }}
                      className="text-xs font-semibold text-[#DC2626] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowZonePicker((v) => !v)}
                    className="min-h-[32px] px-2.5 text-xs font-bold text-[#184285] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg hover:bg-[#DBEAFE] cursor-pointer"
                  >
                    {showZonePicker ? 'Hide Wheel' : shotZone ? 'Edit Zone' : 'Select Zone'}
                  </button>
                </div>
              </div>

              {showZonePicker && (
                <div className="pt-2 border-t border-slate-100">
                  <ShotZoneWheel
                    value={shotZone}
                    onChange={(nextZone) => {
                      setShotZone(nextZone);
                      if (!nextZone) {
                        setShotDistance(null);
                      } else if (!shotDistance) {
                        setShotDistance(
                          inferShotDistance(
                            scoreType === 'none' ? runsValue : 0,
                            isAllRun
                          )
                        );
                      }
                    }}
                    battingStyle={
                      teams.battingTeam.players.find((p) => p.id === strikerId)?.battingStyle
                    }
                    runsHighlight={scoreType === 'none' ? runsValue : null}
                    mode="select"
                    compact
                    shotDistance={shotDistance}
                    onShotDistanceChange={setShotDistance}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Group 3: Wicket (Add Wicket / Edit / Remove) */}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {wicketType === 'none' ? (
              <button
                type="button"
                onClick={() => {
                  setWicketType('caught');
                  setDismissedPlayerId(strikerId);
                  if (!fielderId && wicketkeeperDefault) {
                    setFielderId(wicketkeeperDefault.id);
                  }
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-red-50/60 transition-colors cursor-pointer"
              >
                <span className="text-sm font-bold text-[#DC2626]">
                  Add Wicket
                </span>
                <ChevronRight className="w-4 h-4 text-[#DC2626]" />
              </button>
            ) : (
              <>
                <div className="px-4 py-3 flex items-center justify-between bg-red-50/70">
                  <span className="text-sm font-bold text-[#DC2626]">
                    Wicket Details · {wktMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setWicketType('none');
                      setFielderId('');
                      setIncomingBatterId('');
                      setCrossingsCompleted(false);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-red-100 rounded-md cursor-pointer"
                  >
                    Remove Wicket
                  </button>
                </div>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Dismissal Type
                  </span>
                  <select
                    value={wicketType}
                    onChange={(e) => {
                      const next = e.target.value as DismissalType;
                      setWicketType(next);
                      if (!DISMISSAL_META[next].canDismissNonStriker) {
                        setDismissedPlayerId(strikerId);
                      }
                    }}
                    className="h-9 min-w-0 max-w-[56%] sm:max-w-[200px] px-2.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {ALL_DISMISSAL_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {DISMISSAL_META[dt].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Dismissed Batter
                  </span>
                  <select
                    value={
                      wktMeta.canDismissNonStriker ? dismissedPlayerId : strikerId
                    }
                    disabled={!wktMeta.canDismissNonStriker}
                    onChange={(e) => setDismissedPlayerId(e.target.value)}
                    className="h-9 min-w-0 max-w-[56%] sm:max-w-[200px] px-2.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-55"
                  >
                    <option value={strikerId}>
                      {previewStrikerName} (Striker)
                    </option>
                    {wktMeta.canDismissNonStriker && nonStrikerId && (
                      <option value={nonStrikerId}>
                        {teams.battingTeam.players.find((p) => p.id === nonStrikerId)
                          ?.shortName ?? nonStrikerId}{' '}
                        (Non-Striker)
                      </option>
                    )}
                  </select>
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Fielder
                  </span>
                  <select
                    value={fielderId}
                    onChange={(e) => setFielderId(e.target.value)}
                    className="h-9 min-w-0 max-w-[56%] sm:max-w-[200px] px-2.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="">None / Unassisted</option>
                    <option value="__sub__">Substitute Fielder (sub)</option>
                    {teams.bowlingTeam.players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortName}
                        {getPlayerRoleTags(teams.bowlingTeam, p.id)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Incoming Batter
                  </span>
                  <select
                    value={incomingBatterId}
                    onChange={(e) => setIncomingBatterId(e.target.value)}
                    className="h-9 min-w-0 max-w-[56%] sm:max-w-[200px] px-2.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="">Auto (Next in Order)</option>
                    {availableIncomingBatters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortName}
                        {getPlayerRoleTags(teams.battingTeam, p.id)}
                      </option>
                    ))}
                  </select>
                </label>

                {wktMeta.supportsCrossing && (
                  <label className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs font-semibold text-slate-700">
                      Batters crossed before dismissal
                    </span>
                    <input
                      type="checkbox"
                      checked={crossingsCompleted}
                      onChange={(e) => setCrossingsCompleted(e.target.checked)}
                      className="w-4 h-4 accent-[#184285]"
                    />
                  </label>
                )}
              </>
            )}
          </div>

          {/* Rule Warnings / Validation Preview */}
          {(liveValidation.errors.length > 0 || liveValidation.warnings.length > 0) && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-col gap-1 text-[11px] text-amber-900">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Rule Check at Slot {previewOverLabel}</span>
              </div>
              {liveValidation.errors.map((err, i) => (
                <div key={`err_${i}`} className="text-amber-900 font-medium pl-5">
                  • {err}
                </div>
              ))}
              {liveValidation.warnings.map((warn, i) => (
                <div key={`warn_${i}`} className="text-amber-800 pl-5">
                  • {warn}
                </div>
              ))}
            </div>
          )}

          {/* Info Note on Downstream Replay */}
          <div className="px-3.5 py-2.5 rounded-xl bg-[#184285]/10 border border-[#184285]/20 flex items-start gap-2 text-[11px] text-slate-700">
            <AlertTriangle className="w-3.5 h-3.5 text-[#184285] shrink-0 mt-0.5" />
            <span>
              Tapping <strong>Done</strong> replays the innings sequentially from ball #1, re-indexing over slots and recalculating strike, partnerships, and bowler spells.
            </span>
          </div>

          {/* Group 4: Delete Ball (Edit Mode only) */}
          {mode === 'edit' && editingEvent && onDelete && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-center gap-2 text-sm font-bold text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Ball
                </button>
              ) : (
                <div className="p-3 bg-red-50 flex flex-col gap-2">
                  <p className="text-xs font-medium text-red-900 text-center">
                    Delete delivery {editingEvent.over}.{editingEvent.ballInOver} and re-index subsequent balls?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[40px] text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg cursor-pointer"
                    >
                      Keep Ball
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(editingEvent.eventId);
                        onClose();
                      }}
                      className="min-h-[40px] text-xs font-bold bg-[#DC2626] text-white rounded-lg hover:bg-red-700 cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
