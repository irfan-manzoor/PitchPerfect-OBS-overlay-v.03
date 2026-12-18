import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronRight,
  CloudRain,
  Compass,
  Flag,
  Loader2,
  Mic,
  MoreVertical,
  Redo2,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Tv,
  Undo2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { getResolvedMatchRules, validateDeliveryEvent } from '../engine/cricketEngine';
import {
  DISMISSAL_META,
  inferShotBoundaryType,
  inferShotDistance,
  isLeftHandedBatter,
  SHOT_ZONES,
} from '../engine/formats';
import { getPlayerRoleTags } from '../engine/seed';
import { RecordDeliveryPayload } from '../engine/store';
import {
  ComputedMatchState,
  DeliveryEvent,
  DLSOverride,
  ExtraType,
  InningsEndOverride,
  NoballExtraKind,
  Player,
  ShotZone,
} from '../engine/types';
import {
  detectKeyBroadcastMoment,
  isDeviceOffline,
  OfflineAIError,
  requestLiveCommentary,
} from '../services/aiCommentary';
import { AppScoringSettings, DEFAULT_APP_SETTINGS } from '../services/appSettings';
import { AICommentaryItem } from '../services/offlineStorage';
import { BallByBallTimeline } from './BallByBallTimeline';
import { BallEditorModal } from './BallEditorModal';
import { LineupEditorModal } from './LineupEditorModal';
import { MatchActionsModal } from './MatchActionsModal';
import { ShotZoneWheel } from './ShotZoneWheel';
import { WagonWheelAnalytics } from './WagonWheelAnalytics';
import { WicketModal } from './WicketModal';

interface ScoringConsoleViewProps {
  match: ComputedMatchState;
  allEvents: DeliveryEvent[];
  undoCount: number;
  redoCount: number;
  lastActionLabel: string;
  pendingStrikerId: string | null;
  pendingNonStrikerId: string | null;
  pendingBowlerId: string | null;
  externalOpenActionsKey?: number;
  appSettings?: AppScoringSettings;
  tournamentContext?: { tournamentName: string; fixtureLabel: string } | null;
  onBackToTournament?: () => void;
  aiCommentaryFeed?: AICommentaryItem[];
  onAddAiCommentary?: (matchId: string, item: AICommentaryItem) => void;
  onRecordDelivery: (payload: RecordDeliveryPayload) => void;
  onEditEvent: (
    eventId: string,
    patch: Partial<DeliveryEvent>,
    recomputeDownstreamStrike?: boolean,
    moveToInningsIndex?: number
  ) => void;
  onInsertEvent: (params: {
    innings: number;
    insertAtInningsIndex: number;
    payload: Omit<RecordDeliveryPayload, 'innings'>;
    recomputeDownstreamStrike?: boolean;
  }) => void;
  onDeleteEvent: (eventId: string, recomputeDownstreamStrike?: boolean) => void;
  onUpdateTeamLineup: (params: {
    teamId: string;
    players: Player[];
    substitutes: Player[];
    captainId?: string;
    wicketkeeperId?: string;
  }) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSwapStrike: () => void;
  onSelectBowler: (bowlerId: string) => void;
  onSelectBatters: (strikerId: string, nonStrikerId: string) => void;
  onSelectInnings?: (inningsNumber: number) => void;
  onSetDlsOverride: (dls: DLSOverride) => void;
  onStartNextInnings: () => void;
  onStartSuperOver: () => void;
  onEndInningsEarly: (
    inningsNumber: number,
    reason: InningsEndOverride['reason'],
    note?: string
  ) => void;
  onResolveTieSplitPoints: () => void;
  onFinishMatch: (
    outcome: 'winner' | 'no_result' | 'tied',
    winnerTeamId?: string | null,
    reasonText?: string
  ) => void;
  onActivateSubstitute: (teamId: string, substituteId: string) => void;
  onAddSquadPlayer?: (teamId: string, player: Player) => void;
  onOpenScorecard: () => void;
  onOpenMatchSettings?: () => void;
  onOpenQuickMatch?: () => void;
  onDeleteMatch?: () => void;
  onOpenBroadcastSync?: () => void;
}

export function darkBallTileClass(
  code: string,
  isWicket: boolean,
  isBoundary: boolean,
  isExtra: boolean
): string {
  if (isWicket || code === 'RO' || code === 'TO') {
    return 'bg-[#E14B5A] text-white border-[#DC2626] shadow-xs';
  }
  if (code === 'RH') {
    return 'bg-amber-100 text-amber-800 border-amber-300';
  }
  if (isBoundary) {
    return 'bg-[#10B981] text-white border-[#059669] shadow-xs';
  }
  if (isExtra) {
    return 'bg-[#475569] text-white border-[#334155]';
  }
  if (code === '0') {
    return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
  }
  return 'bg-[#EFF6FF] text-[#184285] border-[#BFDBFE]';
}

function describePendingDelivery(p: RecordDeliveryPayload): string {
  const parts: string[] = [];
  if (p.extraType === 'wide') {
    parts.push(`Wide (${p.extraRuns} run${p.extraRuns === 1 ? '' : 's'})`);
  } else if (p.extraType === 'noball') {
    parts.push(
      `No-Ball (${p.extraRuns}NB${p.runsOffBat > 0 ? ` + ${p.runsOffBat} bat` : ''})`
    );
  } else if (p.extraType === 'bye') {
    parts.push(`${p.extraRuns} Bye${p.extraRuns === 1 ? '' : 's'}`);
  } else if (p.extraType === 'legbye') {
    parts.push(`${p.extraRuns} Leg-Bye${p.extraRuns === 1 ? '' : 's'}`);
  } else if (p.extraType === 'penalty') {
    parts.push(`${p.extraRuns} Penalty Runs`);
  } else if (p.runsOffBat === 0) {
    parts.push('Dot Ball (0 runs)');
  } else {
    parts.push(`${p.runsOffBat} Run${p.runsOffBat === 1 ? '' : 's'}`);
  }
  if (p.wicketType !== 'none') {
    parts.push(`Wicket (${DISMISSAL_META[p.wicketType].label})`);
  }
  if (p.shotZone) {
    const z = SHOT_ZONES.find((sz) => sz.id === p.shotZone);
    if (z) parts.push(`Zone: ${z.label}`);
  }
  return parts.join(' · ');
}

export const ScoringConsoleView: React.FC<ScoringConsoleViewProps> = ({
  match,
  allEvents,
  undoCount,
  redoCount,
  lastActionLabel,
  pendingStrikerId,
  pendingNonStrikerId,
  pendingBowlerId,
  externalOpenActionsKey = 0,
  appSettings = DEFAULT_APP_SETTINGS,
  tournamentContext,
  onBackToTournament,
  aiCommentaryFeed = [],
  onAddAiCommentary,
  onRecordDelivery,
  onEditEvent,
  onInsertEvent,
  onDeleteEvent,
  onUpdateTeamLineup,
  onUndo,
  onRedo,
  onSwapStrike,
  onSelectBowler,
  onSelectBatters,
  onSelectInnings,
  onSetDlsOverride,
  onStartNextInnings,
  onStartSuperOver,
  onEndInningsEarly,
  onResolveTieSplitPoints,
  onFinishMatch,
  onActivateSubstitute,
  onAddSquadPlayer,
  onOpenScorecard,
  onOpenMatchSettings,
  onOpenQuickMatch,
  onDeleteMatch,
  onOpenBroadcastSync,
}) => {
  const inn = match.activeInnings;
  const rules = getResolvedMatchRules(match.config);
  const isFinalOver = inn.nextOver + 1 >= inn.totalOversAllowed;
  const wideBase = isFinalOver ? rules.wideFinalOverValue : rules.wideValue;
  const nbBase = isFinalOver ? rules.noballFinalOverValue : rules.noballValue;

  const effectiveStrikerId =
    pendingStrikerId ?? inn.strikerId ?? inn.battingTeam.players[0]?.id ?? '';
  const effectiveNonStrikerId =
    pendingNonStrikerId ?? inn.nonStrikerId ?? inn.battingTeam.players[1]?.id ?? '';
  const effectiveBowlerId =
    pendingBowlerId ??
    (inn.requiresBowlerChange
      ? inn.eligibleBowlers[0]?.playerId ?? inn.currentBowlerId ?? ''
      : inn.currentBowlerId ?? inn.eligibleBowlers[0]?.playerId ?? '');

  const strikerStats = inn.batters.find((b) => b.playerId === effectiveStrikerId);
  const nonStrikerStats = inn.batters.find((b) => b.playerId === effectiveNonStrikerId);
  const bowlerStats = inn.bowlers.find((b) => b.playerId === effectiveBowlerId);

  const playerName = (p: Player) => (appSettings.showFullNames ? p.name : p.shortName);

  // Modals & Popovers
  const [showPlusRunsModal, setShowPlusRunsModal] = useState(false);
  const [customRunsInput, setCustomRunsInput] = useState(5);
  const [extraModalType, setExtraModalType] = useState<ExtraType | null>(null);
  const [nbBatRuns, setNbBatRuns] = useState(0);
  const [nbExtraKind, setNbExtraKind] = useState<NoballExtraKind>('none');
  const [nbOtherRuns, setNbOtherRuns] = useState(0);
  const [penaltyRunsInput, setPenaltyRunsInput] = useState(5);
  const [penaltyReasonInput, setPenaltyReasonInput] = useState('Fielding penalty');

  const [showWicketModal, setShowWicketModal] = useState(false);

  const [showBowlerModal, setShowBowlerModal] = useState(false);
  const [showRetireModal, setShowRetireModal] = useState(false);
  const [retireEnd, setRetireEnd] = useState<'striker' | 'non_striker'>('striker');
  const [retireKind, setRetireKind] = useState<'retired_hurt' | 'retired_out'>('retired_hurt');
  const [retireIncomingId, setRetireIncomingId] = useState<string>('');

  const [showDlsModal, setShowDlsModal] = useState(false);
  const [dlsEnabled, setDlsEnabled] = useState(match.config.dlsOverride.enabled);
  const [dlsOvers, setDlsOvers] = useState(match.config.dlsOverride.revisedOvers);
  const [dlsTarget, setDlsTarget] = useState(
    match.config.dlsOverride.targetRuns ?? match.config.dlsOverride.revisedTarget
  );
  const [dlsNote, setDlsNote] = useState(match.config.dlsOverride.note ?? '');

  const [showSubModal, setShowSubModal] = useState(false);
  const [showBattersModal, setShowBattersModal] = useState(false);
  const [modalStrikerId, setModalStrikerId] = useState(effectiveStrikerId);
  const [modalNonStrikerId, setModalNonStrikerId] = useState(effectiveNonStrikerId);
  const [toastError, setToastError] = useState<string | null>(null);

  // Confirm Balls & Wagon Wheel Quick Selection
  const [pendingConfirmPayload, setPendingConfirmPayload] =
    useState<RecordDeliveryPayload | null>(null);
  const [queuedShotZone, setQueuedShotZone] = useState<ShotZone | null>(null);
  const [pendingWheelDelivery, setPendingWheelDelivery] =
    useState<Partial<RecordDeliveryPayload> | null>(null);
  const [showShotWheelModal, setShowShotWheelModal] = useState(false);

  // Quick 3-dot row action popovers
  const [openBatterMenu, setOpenBatterMenu] = useState<'striker' | 'non_striker' | null>(null);
  const [openBowlerMenu, setOpenBowlerMenu] = useState(false);

  // Scorer Safety Confirmation Modals
  const [confirmStartNextModal, setConfirmStartNextModal] = useState(false);
  const [confirmSplitTieModal, setConfirmSplitTieModal] = useState(false);
  const [showEndInningsModal, setShowEndInningsModal] = useState(false);
  const [endInningsReason, setEndInningsReason] =
    useState<InningsEndOverride['reason']>('declared');
  const [endInningsNote, setEndInningsNote] = useState('');
  const [showFinishMatchModal, setShowFinishMatchModal] = useState(false);
  const [finishOutcome, setFinishOutcome] = useState<'no_result' | 'winner'>('no_result');
  const [finishWinnerId, setFinishWinnerId] = useState<string>(match.config.teamA.id);
  const [finishNote, setFinishNote] = useState('');

  // View Switchers & Sub-Modals
  const [mobileTab, setMobileTab] = useState<'live' | 'timeline' | 'scorecard' | 'wheel'>('live');
  const [rightPaneTab, setRightPaneTab] = useState<'timeline' | 'scorecard' | 'wheel'>('timeline');
  const [ballEditorState, setBallEditorState] = useState<
    | { mode: 'edit'; event: DeliveryEvent }
    | {
        mode: 'insert';
        inningsNumber: number;
        insertAtInningsIndex: number;
        anchorLabel: string;
      }
    | null
  >(null);
  const [showMatchActions, setShowMatchActions] = useState(false);
  const [showLineupModal, setShowLineupModal] = useState(false);

  const openBallEditor = (ev: DeliveryEvent) => {
    setBallEditorState({ mode: 'edit', event: ev });
  };

  useEffect(() => {
    if (externalOpenActionsKey > 0) {
      setShowMatchActions(true);
    }
  }, [externalOpenActionsKey]);

  // Auto-open Bowler Selection Modal when an over ends and bowler must change
  const prevRequiresBowlerRef = useRef<boolean>(inn.requiresBowlerChange);
  useEffect(() => {
    if (
      inn.requiresBowlerChange &&
      !prevRequiresBowlerRef.current &&
      !inn.isComplete &&
      !pendingBowlerId
    ) {
      setShowBowlerModal(true);
    }
    prevRequiresBowlerRef.current = inn.requiresBowlerChange;
  }, [inn.requiresBowlerChange, inn.isComplete, pendingBowlerId]);

  useEffect(() => {
    setDlsEnabled(match.config.dlsOverride.enabled);
    setDlsOvers(match.config.dlsOverride.revisedOvers);
    setDlsTarget(
      match.config.dlsOverride.targetRuns ?? match.config.dlsOverride.revisedTarget
    );
    setDlsNote(match.config.dlsOverride.note ?? '');
  }, [match.config.dlsOverride]);

  // AI Broadcast Commentary state & automatic key-moment trigger
  const [autoAiEnabled, setAutoAiEnabled] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiOfflineNotice, setAiOfflineNotice] = useState(false);
  const [isOnline, setIsOnline] = useState(() => !isDeviceOffline());
  const prevMatchIdRef = useRef<string>(match.config.matchId);
  const prevTotalEventsRef = useRef<number>(match.totalEvents);
  const lastBallSummary = inn.ballSummaries[inn.ballSummaries.length - 1] ?? null;

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      setAiOfflineNotice(false);
      setAiError((prev) =>
        prev && prev.includes('Offline mode') ? null : prev
      );
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const triggerAiCommentaryForBall = async (
    ball: NonNullable<typeof lastBallSummary>,
    forceTrigger = false
  ) => {
    if (!onAddAiCommentary) return;
    const moment = detectKeyBroadcastMoment(match, ball);
    if (!forceTrigger && !moment.isKeyMoment) return;
    if (aiCommentaryFeed.some((item) => item.eventId === ball.event.eventId)) {
      return;
    }

    // Fail gracefully in offline / airplane mode without interrupting live scoring
    if (isDeviceOffline()) {
      if (forceTrigger) {
        setAiOfflineNotice(true);
        setAiError(
          'Offline mode — AI commentary pauses without internet. Scoring & local IndexedDB saves continue normally.'
        );
      }
      return;
    }

    setAiLoading(true);
    setAiError(null);
    setAiOfflineNotice(false);
    try {
      const item = await requestLiveCommentary(match, ball, moment);
      onAddAiCommentary(match.config.matchId, item);
    } catch (err) {
      if (!forceTrigger && err instanceof OfflineAIError) {
        return;
      }
      setAiOfflineNotice(err instanceof OfflineAIError);
      setAiError(
        err instanceof Error ? err.message : 'Unable to generate AI broadcast call.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    if (prevMatchIdRef.current !== match.config.matchId) {
      prevMatchIdRef.current = match.config.matchId;
      prevTotalEventsRef.current = match.totalEvents;
      setAiError(null);
      return;
    }

    const increased = match.totalEvents > prevTotalEventsRef.current;
    prevTotalEventsRef.current = match.totalEvents;

    if (increased && autoAiEnabled && lastBallSummary) {
      void triggerAiCommentaryForBall(lastBallSummary, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.config.matchId, match.totalEvents, autoAiEnabled]);

  const currentOver = inn.overs[inn.overs.length - 1];
  const thisOverBalls = currentOver && !currentOver.isComplete ? currentOver.balls : [];
  const lastCompletedOver =
    currentOver && currentOver.isComplete
      ? currentOver
      : inn.overs.length >= 2
        ? inn.overs[inn.overs.length - 2]
        : null;

  const commitDelivery = (payload: Partial<RecordDeliveryPayload>, skipConfirm = false) => {
    if (inn.isComplete) return;
    const resolvedShotZone =
      payload.shotZone !== undefined ? payload.shotZone : queuedShotZone;
    const runsForDistance = payload.runsOffBat ?? 0;
    const isAllRunFlag = payload.isAllRun ?? false;

    const fullPayload: RecordDeliveryPayload = {
      innings: inn.inningsNumber,
      strikerId: effectiveStrikerId,
      nonStrikerId: effectiveNonStrikerId,
      bowlerId: effectiveBowlerId,
      runsOffBat: 0,
      extraType: 'none',
      extraRuns: 0,
      wicketType: 'none',
      ...payload,
      shotZone: resolvedShotZone,
      shotDistance: resolvedShotZone
        ? payload.shotDistance ?? inferShotDistance(runsForDistance, isAllRunFlag)
        : null,
      boundaryType: resolvedShotZone
        ? payload.boundaryType ?? inferShotBoundaryType(runsForDistance, isAllRunFlag)
        : null,
    };

    const check = validateDeliveryEvent(
      {
        extraType: fullPayload.extraType,
        extraRuns: fullPayload.extraRuns,
        runsOffBat: fullPayload.runsOffBat,
        wicketType: fullPayload.wicketType,
        dismissedPlayerId: fullPayload.dismissedPlayerId ?? null,
        fielderId: fullPayload.fielderId ?? null,
        bowlerId: fullPayload.bowlerId,
        strikerId: fullPayload.strikerId,
        nonStrikerId: fullPayload.nonStrikerId,
        noballExtraKind: fullPayload.noballExtraKind,
      },
      inn
    );

    if (!check.valid) {
      setToastError(check.errors[0] ?? 'Invalid delivery');
      if (inn.requiresBowlerChange && !pendingBowlerId) {
        setShowBowlerModal(true);
      }
      setTimeout(() => setToastError(null), 3500);
      return;
    }

    if (appSettings.confirmBalls && !skipConfirm) {
      setPendingConfirmPayload(fullPayload);
      return;
    }

    onRecordDelivery(fullPayload);
    if (queuedShotZone) {
      setQueuedShotZone(null);
    }
  };

  const canShowWagonWheelTab =
    appSettings.showWagonWheels || allEvents.some((e) => Boolean(e.shotZone));

  useEffect(() => {
    if (!canShowWagonWheelTab) {
      if (rightPaneTab === 'wheel') setRightPaneTab('timeline');
      if (mobileTab === 'wheel') setMobileTab('live');
    }
  }, [canShowWagonWheelTab, rightPaneTab, mobileTab]);

  const handleCloseShotWheelModal = (saveWithoutZoneIfPending: boolean) => {
    const pending = pendingWheelDelivery;
    setShowShotWheelModal(false);
    setPendingWheelDelivery(null);
    if (pending && saveWithoutZoneIfPending) {
      commitDelivery({
        ...pending,
        shotZone: null,
        shotDistance: null,
        boundaryType: null,
      });
    }
  };

  useEffect(() => {
    if (!showShotWheelModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseShotWheelModal(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showShotWheelModal, pendingWheelDelivery]);

  const handleKeypadRunTap = (runsOffBat: number) => {
    if (inn.isComplete) return;
    const shouldPromptWheel =
      appSettings.showWagonWheels &&
      !queuedShotZone &&
      (runsOffBat === 4 ||
        runsOffBat === 6 ||
        (appSettings.wagonWheelAllRuns &&
          (runsOffBat === 1 || runsOffBat === 2 || runsOffBat === 3)));

    if (!shouldPromptWheel) {
      commitDelivery({ runsOffBat });
      return;
    }

    const preCheck = validateDeliveryEvent(
      {
        extraType: 'none',
        extraRuns: 0,
        runsOffBat,
        wicketType: 'none',
        dismissedPlayerId: null,
        fielderId: null,
        bowlerId: effectiveBowlerId,
        strikerId: effectiveStrikerId,
        nonStrikerId: effectiveNonStrikerId,
      },
      inn
    );

    if (!preCheck.valid) {
      setToastError(preCheck.errors[0] ?? 'Invalid delivery');
      if (inn.requiresBowlerChange && !pendingBowlerId) {
        setShowBowlerModal(true);
      }
      setTimeout(() => setToastError(null), 3500);
      return;
    }

    setPendingWheelDelivery({ runsOffBat });
    setShowShotWheelModal(true);
  };

  const openWicketModal = () => {
    setShowWicketModal(true);
  };

  const handleConfirmRetire = () => {
    const dismissedPlayerId =
      retireEnd === 'non_striker' ? effectiveNonStrikerId : effectiveStrikerId;
    commitDelivery({
      runsOffBat: 0,
      extraType: 'none',
      extraRuns: 0,
      wicketType: retireKind,
      dismissedPlayerId,
      incomingBatterId: retireIncomingId || null,
    });
    setShowRetireModal(false);
  };

  const handleSaveDls = () => {
    const safeOvers = Math.max(1, Math.min(match.config.totalOvers, dlsOvers));
    const safeTarget = Math.max(1, dlsTarget);
    onSetDlsOverride({
      enabled: dlsEnabled,
      revisedOvers: safeOvers,
      revisedTarget: safeTarget,
      targetRuns: safeTarget,
      note: dlsNote,
    });
    setShowDlsModal(false);
  };

  const hasSubstitutes =
    (inn.battingTeam.substitutes?.length ?? 0) > 0 ||
    (inn.bowlingTeam.substitutes?.length ?? 0) > 0;

  const batted = inn.batters.filter((b) => b.didBat);
  const bowled = inn.bowlers.filter(
    (bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0
  );

  // Reusable compact inline scorecard panel for quick reference on mobile tab or desktop toggle
  const renderCompactScorecard = () => (
    <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs flex flex-col">
      <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F4F6F9] flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1E293B]">
            Scorecard · {inn.battingTeam.shortCode} {inn.runs}/{inn.wickets}
          </h3>
          <p className="text-[11px] font-mono tabular-nums text-[#64748B]">
            {inn.oversDisplay} / {inn.totalOversAllowed}.0 ov · CRR {inn.currentRunRate.toFixed(2)}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenScorecard}
          className="px-3 py-1.5 text-xs font-bold bg-[#184285] hover:bg-[#256BB2] text-white rounded-lg cursor-pointer"
        >
          Full View
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#ECEFF3] border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
              <th className="py-2 pl-4 text-left">Batter</th>
              <th className="py-2 px-2 text-right">R</th>
              <th className="py-2 px-2 text-right">B</th>
              <th className="py-2 px-2 text-right">4s</th>
              <th className="py-2 px-2 text-right">6s</th>
              <th className="py-2 pr-4 text-right">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {batted.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#64748B]">
                  No batters have batted yet.
                </td>
              </tr>
            ) : (
              batted.map((b) => (
                <tr key={b.playerId} className="bg-white">
                  <td className="py-2 pl-4 pr-2">
                    <div className="font-semibold text-[#1E293B]">
                      {playerName(b.player)}
                      {b.isOnStrike ? ' *' : ''}
                    </div>
                    <div
                      className={`text-[10px] ${
                        b.status === 'out' ? 'text-[#64748B]' : 'text-[#0095D9] font-medium'
                      }`}
                    >
                      {b.dismissalText}
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-[#1E293B]">
                    {b.runs}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                    {b.balls}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                    {b.fours}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                    {b.sixes}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-[#475569]">
                    {b.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-2 bg-[#F8FAFC] border-y border-[#E2E8F0] flex items-center justify-between text-[11px] font-mono tabular-nums text-[#475569]">
        <span>
          Extras {inn.extras.total} (wd {inn.extras.wides}, nb {inn.extras.noballs}, b {inn.extras.byes}, lb {inn.extras.legbyes})
        </span>
        <span className="font-bold text-[#1E293B]">
          Total {inn.runs}/{inn.wickets}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#ECEFF3] border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
              <th className="py-2 pl-4 text-left">Bowler</th>
              <th className="py-2 px-2 text-right">O</th>
              <th className="py-2 px-2 text-right">M</th>
              <th className="py-2 px-2 text-right">R</th>
              <th className="py-2 px-2 text-right">W</th>
              <th className="py-2 pr-4 text-right">Econ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] font-mono tabular-nums">
            {bowled.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 font-sans text-center text-[#64748B]">
                  No overs bowled yet.
                </td>
              </tr>
            ) : (
              bowled.map((bw) => (
                <tr key={bw.playerId} className="bg-white">
                  <td className="py-2 pl-4 font-sans font-semibold text-[#1E293B]">
                    {playerName(bw.player)}
                  </td>
                  <td className="py-2 px-2 text-right text-[#475569]">{bw.oversDisplay}</td>
                  <td className="py-2 px-2 text-right text-[#64748B]">{bw.maidens}</td>
                  <td className="py-2 px-2 text-right text-[#475569]">{bw.runsConceded}</td>
                  <td className="py-2 px-2 text-right font-bold text-[#184285]">{bw.wickets}</td>
                  <td className="py-2 pr-4 text-right text-[#475569]">
                    {bw.economy.toFixed(2)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="max-w-[1440px] w-full min-w-0 mx-auto px-3 sm:px-6 py-4 sm:py-5 flex flex-col gap-3.5 pb-24 md:pb-10">
      {tournamentContext && onBackToTournament && (
        <div className="bg-white border border-[#0095D9]/45 rounded-xl flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs shadow-xs">
          <div className="flex items-center gap-2 text-[#1E293B]">
            <Trophy className="w-3.5 h-3.5 text-[#184285]" />
            <span className="font-bold text-[#184285]">
              {tournamentContext.tournamentName}
            </span>
            <span className="text-[#94A3B8]">·</span>
            <span className="text-[#475569] font-medium">{tournamentContext.fixtureLabel}</span>
            <span className="text-[#94A3B8]">·</span>
            <span className="text-[#0095D9] font-semibold">
              Auto-syncing to Standings
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToTournament}
            className="inline-flex items-center gap-1 font-bold text-[#184285] hover:text-[#0095D9] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Tournament
          </button>
        </div>
      )}

      {!tournamentContext && match.totalEvents === 0 && onOpenQuickMatch && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs shadow-xs">
          <div className="text-[#475569]">
            <span className="font-bold text-[#1E293B]">New Match Ready</span>
            <span className="text-[#CBD5E1] mx-2">·</span>
            <span>
              Score immediately below or configure teams, format, and toss in Quick Match.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenQuickMatch}
            className="px-3.5 py-1.5 bg-[#184285] hover:bg-[#256BB2] text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Quick Match Setup
          </button>
        </div>
      )}

      {/* Top Mode / View & Innings Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center p-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-x-auto max-w-full">
          {[1, 2, ...match.inningsOrder.filter((n) => n > 2)].map((n) => {
            const innState = match.inningsMap[n];
            const active = match.activeInningsNumber === n;
            const disabled = !innState && n === 2 && match.totalEvents === 0;
            const label =
              n === 1
                ? '1st Innings'
                : n === 2
                  ? '2nd Innings'
                  : `Super Over ${Math.ceil((n - 2) / 2)}.${n % 2 === 1 ? '1' : '2'}`;
            return (
              <button
                key={n}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (innState && onSelectInnings) {
                    onSelectInnings(n);
                  } else if (n === 2 && match.canStartSecondInnings) {
                    setConfirmStartNextModal(true);
                  }
                }}
                className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#184285] text-white'
                    : 'text-[#475569] hover:text-[#184285]'
                }`}
              >
                {label}
                {innState ? ` (${innState.runs}/${innState.wickets})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {/* Desktop Right-Pane Mode Toggle */}
          <div className="hidden lg:inline-flex items-center p-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xs">
            <button
              type="button"
              onClick={() => setRightPaneTab('timeline')}
              className={`min-h-[32px] px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                rightPaneTab === 'timeline'
                  ? 'bg-[#184285] text-white'
                  : 'text-[#475569] hover:text-[#184285]'
              }`}
            >
              Ball-by-Ball ({inn.ballSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => setRightPaneTab('scorecard')}
              className={`min-h-[32px] px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                rightPaneTab === 'scorecard'
                  ? 'bg-[#184285] text-white'
                  : 'text-[#475569] hover:text-[#184285]'
              }`}
            >
              Scorecard
            </button>
            {canShowWagonWheelTab && (
              <button
                type="button"
                onClick={() => setRightPaneTab('wheel')}
                className={`min-h-[32px] px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  rightPaneTab === 'wheel'
                    ? 'bg-[#184285] text-white'
                    : 'text-[#475569] hover:text-[#184285]'
                }`}
              >
                Wagon Wheel
              </button>
            )}
          </div>

          {onOpenBroadcastSync && (
            <button
              type="button"
              onClick={onOpenBroadcastSync}
              title="OBS Studio Broadcast Overlay & Live Sync"
              className="min-h-[38px] px-3 text-xs font-semibold bg-white border border-[#E2E8F0] text-[#184285] hover:border-[#0095D9] rounded-xl inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Tv className="w-3.5 h-3.5 text-[#0095D9]" />
              <span className="hidden sm:inline">OBS Broadcast</span>
            </button>
          )}

          {onOpenMatchSettings && (
            <button
              type="button"
              onClick={onOpenMatchSettings}
              className="min-h-[38px] px-3 text-xs font-semibold bg-white border border-[#E2E8F0] text-[#1E293B] hover:border-[#0095D9] rounded-xl inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#184285]" />
              <span className="hidden sm:inline">Match Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* Match Summary Strip (Daylight Scoresheet Header) */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          {/* Left: Team Badge + Score + Overs */}
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
              <span className="font-bold text-[#1E293B]">
                {inn.battingTeam.name} vs {inn.bowlingTeam.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#475569]">
                {match.config.format === 'CUSTOM'
                  ? `${match.config.totalOvers} Overs`
                  : match.config.format}
              </span>
              {inn.activePowerplay && (
                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] font-mono text-[10px] font-bold text-[#184285]">
                  {inn.activePowerplay.label}
                </span>
              )}
              {inn.isFreeHit && (
                <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 font-mono text-[10px] font-bold text-amber-800">
                  FREE HIT
                </span>
              )}
              {inn.isDlsApplied && (
                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 font-mono text-[10px] font-bold text-amber-800">
                  DLS ({inn.totalOversAllowed} ov)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center font-mono text-xs font-extrabold text-white shrink-0"
                  style={{ backgroundColor: inn.battingTeam.color || '#184285' }}
                >
                  {inn.battingTeam.shortCode.slice(0, 3)}
                </span>
                <span className="font-mono tabular-nums text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E293B] leading-none">
                  {inn.runs}/{inn.wickets}
                </span>
              </div>

              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] font-mono tabular-nums text-xs sm:text-sm font-bold text-[#1E293B]">
                {inn.oversDisplay} / {inn.totalOversAllowed}.0 ov
              </span>
            </div>
          </div>

          {/* Right: Situation Pills (CRR, RRR, Target, Rem) */}
          <div className="flex flex-wrap items-stretch gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#E2E8F0]">
            <div className="px-3 py-1.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] flex flex-col justify-center min-w-[70px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                CRR
              </span>
              <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#1E293B]">
                {inn.currentRunRate.toFixed(2)}
              </span>
            </div>

            {inn.target !== null ? (
              <>
                <div className="px-3 py-1.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] flex flex-col justify-center min-w-[70px]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    RRR
                  </span>
                  <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#184285]">
                    {inn.requiredRunRate !== null ? inn.requiredRunRate.toFixed(2) : '—'}
                  </span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex flex-col justify-center min-w-[82px]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#184285]">
                    Target
                  </span>
                  <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#184285]">
                    {inn.target}
                  </span>
                </div>
              </>
            ) : (
              <div className="px-3 py-1.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] flex flex-col justify-center min-w-[78px]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  Remaining
                </span>
                <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#1E293B]">
                  {inn.remainingBalls}b
                </span>
              </div>
            )}

            <div className="px-3 py-1.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] flex flex-col justify-center min-w-[70px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                Extras
              </span>
              <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#1E293B]">
                {inn.extras.total}
              </span>
            </div>
          </div>
        </div>

        {/* 2nd Innings Chase Bar */}
        {inn.target !== null && inn.runsNeeded !== null && (
          <div className="px-4 sm:px-5 py-2 bg-gradient-to-r from-[#184285] to-[#0095D9] text-white flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <span className="font-mono tabular-nums">
                {inn.runsNeeded <= 0
                  ? `${inn.battingTeam.shortCode} reached target (${inn.target})`
                  : `Need ${inn.runsNeeded} runs off ${inn.remainingBalls} balls • RRR ${
                      inn.requiredRunRate !== null ? inn.requiredRunRate.toFixed(2) : '—'
                    }`}
              </span>
              <span className="font-mono tabular-nums text-[11px] font-bold text-white/95">
                {inn.runs} / {inn.target} (
                {Math.min(100, Math.round((inn.runs / Math.max(1, inn.target)) * 100))}%)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-all duration-300"
                style={{
                  width: `${Math.max(2, Math.min(100, Math.round((inn.runs / Math.max(1, inn.target)) * 100)))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* External Scoreboard Broadcast Ticker (when enabled in Match Settings) */}
        {appSettings.externalScoreboard && (
          <div className="px-4 py-1.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-[11px] text-[#184285]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Tv className="w-3.5 h-3.5 text-[#0095D9]" />
              External Scoreboard Feed Active
            </span>
            <span className="font-mono tabular-nums text-[#475569] truncate">
              {inn.battingTeam.shortCode} {inn.runs}/{inn.wickets} ({inn.oversDisplay}) · {strikerStats ? `${strikerStats.player.shortName} ${strikerStats.runs}*` : ''}
            </span>
          </div>
        )}
      </section>

      {/* Bowler Required / Innings Complete / Error Toast */}
      {toastError && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#E14B5A]" />
          <span>{toastError}</span>
        </div>
      )}

      {inn.requiresBowlerChange && !pendingBowlerId && !inn.isComplete && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900 font-medium">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              End of over {inn.nextOver}. Select the next bowler to continue.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowBowlerModal(true)}
            className="min-h-[40px] px-4 text-xs font-bold bg-[#184285] text-white rounded-lg hover:bg-[#256BB2] cursor-pointer"
          >
            Select Bowler
          </button>
        </div>
      )}

      {inn.isComplete && (
        <div className="bg-white border border-[#0095D9]/50 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
          <div>
            <div className="font-display text-lg font-bold text-[#1E293B]">
              {match.canStartSecondInnings
                ? '1st Innings Complete'
                : match.canStartSuperOver
                  ? 'Scores Tied — Tie Resolution'
                  : match.status === 'super_over_break'
                    ? `Super Over ${inn.superOverRound} Break`
                    : match.status === 'no_result'
                      ? 'Match Abandoned / No Result'
                      : 'Match Complete'}
            </div>
            <p className="text-sm text-[#475569] mt-0.5">{match.resultText}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenScorecard}
              className="min-h-[42px] px-4 text-xs font-semibold bg-[#F4F6F9] text-[#1E293B] border border-[#CBD5E1] rounded-xl hover:border-[#184285] cursor-pointer"
            >
              View Full Scorecard
            </button>
            {(match.canStartSecondInnings || match.status === 'super_over_break') && (
              <button
                type="button"
                onClick={() => setConfirmStartNextModal(true)}
                className="min-h-[42px] px-5 text-xs font-bold bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] cursor-pointer"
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
                className="min-h-[42px] px-5 text-xs font-bold bg-[#E14B5A] text-white rounded-xl hover:bg-[#DC2626] cursor-pointer"
              >
                Start Super Over
              </button>
            )}
            {match.canSplitTiePoints && (
              <button
                type="button"
                onClick={() => setConfirmSplitTieModal(true)}
                className="min-h-[42px] px-4 text-xs font-bold bg-amber-500 text-white rounded-xl hover:bg-amber-600 cursor-pointer"
              >
                Finalize Tie (Split Points)
              </button>
            )}
          </div>
        </div>
      )}

      {inn.validationWarnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-bold">
                {inn.validationWarnings.length} Rule Warning
                {inn.validationWarnings.length === 1 ? '' : 's'} After Edit / Insert
              </div>
              <div className="text-[11px] text-amber-800 truncate">
                {inn.validationWarnings[0]}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileTab('timeline')}
            className="lg:hidden min-h-[34px] px-3 text-xs font-bold bg-[#184285] text-white rounded-lg cursor-pointer"
          >
            Review Timeline
          </button>
        </div>
      )}

      {/* Mobile Segmented Switcher: Live | Ball-by-Ball | Scorecard | Wheel */}
      <div
        className={`lg:hidden grid p-1 rounded-xl bg-white border border-[#E2E8F0] shadow-xs ${
          canShowWagonWheelTab ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {(
          [
            { id: 'live', label: 'Live' },
            { id: 'timeline', label: `Balls (${inn.ballSummaries.length})` },
            { id: 'scorecard', label: 'Scorecard' },
            ...(canShowWagonWheelTab ? [{ id: 'wheel', label: 'Wheel' } as const] : []),
          ] as const
        ).map((tabItem) => (
          <button
            key={tabItem.id}
            type="button"
            onClick={() => setMobileTab(tabItem.id)}
            className={`min-h-[38px] px-2 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              mobileTab === tabItem.id
                ? 'bg-[#184285] text-white'
                : 'text-[#475569] hover:text-[#184285]'
            }`}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

      {/* Main 12-Col Console Grid (Left 7 Cols: Scoresheet + Keypad, Right 5 Cols: Timeline or Scorecard) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div
          className={`lg:col-span-7 min-w-0 flex-col gap-3.5 ${
            mobileTab !== 'live' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* BATTERS & BOWLERS SCORESHEET CARD */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-visible shadow-xs">
            {/* BATTERS Header */}
            <div className="px-3 sm:px-4 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] rounded-t-xl grid grid-cols-[minmax(0,1fr)_28px_24px_22px_22px_38px_24px] sm:grid-cols-[1fr_repeat(5,44px)_32px] items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              <span>BATTERS</span>
              <span className="text-right">R</span>
              <span className="text-right">B</span>
              <span className="text-right">4s</span>
              <span className="text-right">6s</span>
              <span className="text-right">SR</span>
              <span className="sr-only">Menu</span>
            </div>

            {/* Striker & Non-Striker Rows */}
            <div className="divide-y divide-[#E2E8F0]">
              {(
                [
                  { key: 'striker' as const, stats: strikerStats, isStriker: true },
                  { key: 'non_striker' as const, stats: nonStrikerStats, isStriker: false },
                ] as const
              ).map(({ key, stats, isStriker }) =>
                stats ? (
                  <div
                    key={key}
                    className="relative px-3 sm:px-4 py-2.5 grid grid-cols-[minmax(0,1fr)_28px_24px_22px_22px_38px_24px] sm:grid-cols-[1fr_repeat(5,44px)_32px] items-center gap-1"
                  >
                    <div className="min-w-0 pr-1 sm:pr-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isStriker) onSwapStrike();
                        }}
                        title={isStriker ? 'On Strike' : 'Tap to put on Strike'}
                        className={`max-w-full inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm font-bold truncate transition-colors cursor-pointer ${
                          isStriker
                            ? 'bg-[#184285] text-white shadow-xs'
                            : 'bg-white text-[#184285] border border-[#CBD5E1] hover:border-[#0095D9] hover:bg-[#EFF6FF]'
                        }`}
                      >
                        <span className="truncate">{playerName(stats.player)}</span>
                        {isStriker && <span className="font-mono shrink-0">*</span>}
                      </button>
                      <span className="text-[10px] font-mono text-[#64748B] shrink-0 hidden sm:inline">
                        {getPlayerRoleTags(inn.battingTeam, stats.playerId)}
                      </span>
                    </div>

                    <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-extrabold text-[#1E293B]">
                      {stats.runs}
                    </span>
                    <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-medium text-[#475569]">
                      {stats.balls}
                    </span>
                    <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-medium text-[#475569]">
                      {stats.fours}
                    </span>
                    <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-medium text-[#475569]">
                      {stats.sixes}
                    </span>
                    <span className="text-right font-mono tabular-nums text-[11px] sm:text-xs font-medium text-[#64748B]">
                      {stats.strikeRate.toFixed(1)}
                    </span>

                    <div className="relative flex justify-end">
                      <button
                        type="button"
                        aria-label={`Actions for ${stats.player.shortName}`}
                        onClick={() => {
                          setOpenBowlerMenu(false);
                          setOpenBatterMenu((prev) => (prev === key ? null : key));
                        }}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#184285] hover:bg-[#F4F6F9] cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {openBatterMenu === key && (
                        <div className="absolute right-0 top-8 z-30 w-44 bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              onSwapStrike();
                              setOpenBatterMenu(null);
                            }}
                            className="w-full px-3 py-2 text-left text-[#1E293B] hover:bg-[#F4F6F9] font-medium cursor-pointer"
                          >
                            Swap Strike
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModalStrikerId(effectiveStrikerId);
                              setModalNonStrikerId(effectiveNonStrikerId);
                              setShowBattersModal(true);
                              setOpenBatterMenu(null);
                            }}
                            className="w-full px-3 py-2 text-left text-[#1E293B] hover:bg-[#F4F6F9] font-medium cursor-pointer"
                          >
                            Change Batter Pair
                          </button>
                          <button
                            type="button"
                            disabled={inn.isComplete}
                            onClick={() => {
                              setRetireEnd(key);
                              setRetireKind('retired_hurt');
                              setRetireIncomingId('');
                              setShowRetireModal(true);
                              setOpenBatterMenu(null);
                            }}
                            className="w-full px-3 py-2 text-left text-amber-700 hover:bg-amber-50 font-medium disabled:opacity-40 cursor-pointer"
                          >
                            Retire {isStriker ? 'Striker' : 'Non-Striker'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowLineupModal(true);
                              setOpenBatterMenu(null);
                            }}
                            className="w-full px-3 py-2 text-left text-[#184285] hover:bg-[#EFF6FF] font-semibold border-t border-[#E2E8F0] cursor-pointer"
                          >
                            Edit Lineups
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : null
              )}
            </div>

            {/* P'SHIP Summary Row */}
            <div className="px-3.5 sm:px-4 py-2 bg-[#F8FAFC] border-y border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold uppercase tracking-wider text-[11px] text-[#475569]">
                  P&apos;SHIP
                </span>
                {inn.activePartnership ? (
                  <span className="font-mono tabular-nums font-bold text-[#1E293B]">
                    {inn.activePartnership.runs} ({inn.activePartnership.balls})
                  </span>
                ) : (
                  <span className="text-[#64748B]">—</span>
                )}
              </div>
              {inn.activePartnership && (
                <span className="font-mono tabular-nums text-[11px] text-[#64748B] truncate">
                  {inn.activePartnership.batter1Name} {inn.activePartnership.batter1Runs}({inn.activePartnership.batter1Balls}) ·{' '}
                  {inn.activePartnership.batter2Name} {inn.activePartnership.batter2Runs}({inn.activePartnership.batter2Balls})
                </span>
              )}
            </div>

            {/* BOWLERS Header */}
            <div className="px-3 sm:px-4 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] grid grid-cols-[minmax(0,1fr)_30px_20px_28px_22px_38px_24px] sm:grid-cols-[1fr_repeat(5,44px)_32px] items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              <span>BOWLERS</span>
              <span className="text-right">O</span>
              <span className="text-right">M</span>
              <span className="text-right">R</span>
              <span className="text-right">W</span>
              <span className="text-right">ECON</span>
              <span className="sr-only">Menu</span>
            </div>

            {/* Active Bowler Row */}
            <div className="relative px-3 sm:px-4 py-2.5 grid grid-cols-[minmax(0,1fr)_30px_20px_28px_22px_38px_24px] sm:grid-cols-[1fr_repeat(5,44px)_32px] items-center gap-1 border-b border-[#E2E8F0]">
              <div className="min-w-0 pr-1 sm:pr-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowBowlerModal(true)}
                  title="Tap to change bowler"
                  className="max-w-full inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm font-bold bg-[#EFF6FF] text-[#184285] border border-[#0095D9]/50 hover:bg-[#DBEAFE] truncate cursor-pointer"
                >
                  <span className="truncate">
                    {bowlerStats ? playerName(bowlerStats.player) : 'Select Bowler'}
                  </span>
                </button>
                {bowlerStats && (
                  <span className="text-[10px] font-mono text-[#64748B] shrink-0 hidden sm:inline">
                    {getPlayerRoleTags(inn.bowlingTeam, bowlerStats.playerId)}
                  </span>
                )}
              </div>

              <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-bold text-[#1E293B]">
                {bowlerStats?.oversDisplay ?? '0.0'}
              </span>
              <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-medium text-[#475569]">
                {bowlerStats?.maidens ?? 0}
              </span>
              <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-medium text-[#475569]">
                {bowlerStats?.runsConceded ?? 0}
              </span>
              <span className="text-right font-mono tabular-nums text-xs sm:text-sm font-extrabold text-[#184285]">
                {bowlerStats?.wickets ?? 0}
              </span>
              <span className="text-right font-mono tabular-nums text-[11px] sm:text-xs font-medium text-[#64748B]">
                {bowlerStats ? bowlerStats.economy.toFixed(2) : '0.00'}
              </span>

              <div className="relative flex justify-end">
                <button
                  type="button"
                  aria-label="Bowler actions"
                  onClick={() => {
                    setOpenBatterMenu(null);
                    setOpenBowlerMenu((v) => !v);
                  }}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#184285] hover:bg-[#F4F6F9] cursor-pointer"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {openBowlerMenu && (
                  <div className="absolute right-0 top-8 z-30 w-44 bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowBowlerModal(true);
                        setOpenBowlerMenu(false);
                      }}
                      className="w-full px-3 py-2 text-left text-[#1E293B] hover:bg-[#F4F6F9] font-medium cursor-pointer"
                    >
                      Change Bowler
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLineupModal(true);
                        setOpenBowlerMenu(false);
                      }}
                      className="w-full px-3 py-2 text-left text-[#184285] hover:bg-[#EFF6FF] font-semibold border-t border-[#E2E8F0] cursor-pointer"
                    >
                      Edit Lineups
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* This Over Strip */}
            <div className="px-3.5 sm:px-4 py-2.5 bg-white rounded-b-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  {thisOverBalls.length > 0
                    ? `Over ${inn.nextOver + 1}`
                    : lastCompletedOver
                      ? `Prev Ov ${lastCompletedOver.displayOver}`
                      : 'This Over'}
                </span>
                {thisOverBalls.length > 0 ? (
                  thisOverBalls.map((b) => (
                    <button
                      key={b.event.eventId}
                      type="button"
                      onClick={() => openBallEditor(b.event)}
                      title={`${b.commentary} (Tap to edit)`}
                      className={`min-w-[34px] h-[34px] px-2 inline-flex items-center justify-center font-mono tabular-nums text-xs font-bold border rounded-full hover:ring-2 hover:ring-[#0095D9]/60 transition-all cursor-pointer ${darkBallTileClass(
                        b.code,
                        b.isWicket,
                        b.isBoundary,
                        b.isExtra
                      )}`}
                    >
                      {b.code}
                    </button>
                  ))
                ) : lastCompletedOver ? (
                  lastCompletedOver.balls.map((b) => (
                    <button
                      key={b.event.eventId}
                      type="button"
                      onClick={() => openBallEditor(b.event)}
                      title={`${b.commentary} (Tap to edit)`}
                      className="min-w-[32px] h-[32px] px-2 inline-flex items-center justify-center font-mono tabular-nums text-[11px] font-semibold border border-[#CBD5E1] bg-[#F8FAFC] text-[#475569] hover:border-[#0095D9] rounded-full transition-colors cursor-pointer"
                    >
                      {b.code}
                    </button>
                  ))
                ) : (
                  <span className="text-xs text-[#94A3B8]">
                    Tap keypad below to score first delivery
                  </span>
                )}
              </div>

              {appSettings.showWagonWheels && (
                <button
                  type="button"
                  onClick={() => setShowShotWheelModal(true)}
                  className={`min-h-[30px] px-2.5 text-[11px] font-semibold rounded-full border inline-flex items-center gap-1 cursor-pointer ${
                    queuedShotZone
                      ? 'bg-[#184285] text-white border-[#184285]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                  }`}
                >
                  <Compass className="w-3 h-3" />
                  {queuedShotZone
                    ? SHOT_ZONES.find((z) => z.id === queuedShotZone)?.short ?? 'Zone'
                    : 'Zone'}
                </button>
              )}
            </div>
          </section>

          {/* SCORING KEYPAD (Exact 3-Row Circular & Pill Layout) */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 sm:p-4 shadow-xs flex flex-col gap-3 touch-manipulation select-none">
            {/* Row 1: Dot, 1, 2, 3, Undo */}
            <div className="grid grid-cols-5 gap-2 sm:gap-3">
              {[
                { r: 0, label: '•', title: 'Dot Ball (0 runs)' },
                { r: 1, label: '1', title: '1 Run' },
                { r: 2, label: '2', title: '2 Runs' },
                { r: 3, label: '3', title: '3 Runs' },
              ].map(({ r, label, title }) => (
                <button
                  key={r}
                  type="button"
                  title={title}
                  disabled={inn.isComplete}
                  onClick={() => handleKeypadRunTap(r)}
                  className="h-14 sm:h-16 rounded-full font-mono tabular-nums text-xl sm:text-2xl font-bold bg-[#F8FAFC] text-[#1E293B] border border-[#CBD5E1] hover:border-[#0095D9] hover:bg-[#EFF6FF] active:scale-[0.97] disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer tactile-key"
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                disabled={undoCount === 0}
                onClick={onUndo}
                title={undoCount > 0 ? `Undo (${undoCount})` : 'Nothing to undo'}
                className="h-14 sm:h-16 rounded-full bg-[#184285] hover:bg-[#256BB2] text-white border border-[#184285] flex flex-col items-center justify-center active:scale-[0.97] disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
              >
                <Undo2 className="w-5 h-5" />
                {undoCount > 0 && (
                  <span className="text-[9px] font-mono font-bold leading-none mt-0.5">
                    {undoCount}
                  </span>
                )}
              </button>
            </div>

            {/* Row 2: 4, 6, 5+, END OVER, ACTIONS */}
            <div className="grid grid-cols-5 gap-2 sm:gap-3">
              {[4, 6].map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={inn.isComplete}
                  onClick={() => handleKeypadRunTap(r)}
                  className="h-14 sm:h-16 rounded-full font-mono tabular-nums text-xl sm:text-2xl font-extrabold bg-[#ECFDF5] text-[#047857] border border-[#10B981]/50 hover:bg-[#D1FAE5] active:scale-[0.97] disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer tactile-key"
                >
                  {r}
                </button>
              ))}

              <button
                type="button"
                disabled={inn.isComplete}
                onClick={() => {
                  setCustomRunsInput(5);
                  setShowPlusRunsModal(true);
                }}
                title="5, 7, or overthrow runs"
                className="h-14 sm:h-16 rounded-full font-mono tabular-nums text-base sm:text-lg font-bold bg-[#F8FAFC] text-[#1E293B] border border-[#CBD5E1] hover:border-[#0095D9] hover:bg-[#EFF6FF] active:scale-[0.97] disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer tactile-key"
              >
                5+
              </button>

              <button
                type="button"
                disabled={inn.isComplete}
                onClick={() => setShowBowlerModal(true)}
                title="End Over / Change Bowler"
                className="h-14 sm:h-16 px-1 rounded-full font-display text-[10px] sm:text-[11px] font-extrabold tracking-wide leading-tight bg-[#F4F6F9] text-[#1E293B] border border-[#CBD5E1] hover:border-[#184285] hover:bg-[#ECEFF3] active:scale-[0.97] disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                END OVER
              </button>

              <button
                type="button"
                onClick={() => setShowMatchActions(true)}
                title="Match Actions Menu"
                className="h-14 sm:h-16 px-1 rounded-full font-display text-[10px] sm:text-[11px] font-extrabold tracking-wide leading-tight bg-[#EFF6FF] text-[#184285] border border-[#184285]/35 hover:bg-[#184285] hover:text-white active:scale-[0.97] transition-all cursor-pointer"
              >
                ACTIONS
              </button>
            </div>

            {/* Row 3: WIDE, NO BALL, BYE, LEG BYE, WICKET */}
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 pt-1">
              {(
                [
                  ['wide', 'WIDE'],
                  ['noball', 'NO BALL'],
                  ['bye', 'BYE'],
                  ['legbye', 'LEG BYE'],
                ] as [ExtraType, string][]
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  disabled={inn.isComplete}
                  onClick={() => {
                    setNbBatRuns(0);
                    setNbExtraKind('none');
                    setNbOtherRuns(0);
                    setExtraModalType(type);
                  }}
                  className="min-h-[46px] px-1 rounded-full font-display text-[10px] sm:text-xs font-bold tracking-wide bg-[#475569] hover:bg-[#334155] text-white active:scale-[0.97] disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                disabled={inn.isComplete}
                onClick={openWicketModal}
                className="min-h-[46px] px-1 rounded-full font-display text-[10px] sm:text-xs font-extrabold tracking-wide bg-[#E14B5A] hover:bg-[#DC2626] text-white active:scale-[0.97] disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
              >
                WICKET
              </button>
            </div>

            {/* Compact Secondary Utilities */}
            <div className="pt-2.5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={redoCount === 0}
                  onClick={onRedo}
                  className="min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1] rounded-lg hover:border-[#184285] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                  Redo
                </button>
                <button
                  type="button"
                  disabled={inn.isComplete}
                  onClick={() => setExtraModalType('penalty')}
                  className="min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1] rounded-lg hover:border-[#184285] disabled:opacity-35 cursor-pointer"
                >
                  Penalty
                </button>
                <button
                  type="button"
                  onClick={() => setShowDlsModal(true)}
                  className={`min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold border rounded-lg cursor-pointer ${
                    match.config.dlsOverride.enabled
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:border-[#184285]'
                  }`}
                >
                  <CloudRain className="w-3.5 h-3.5" />
                  DLS
                </button>
                {hasSubstitutes && (
                  <button
                    type="button"
                    onClick={() => setShowSubModal(true)}
                    className="min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold bg-[#F8FAFC] text-[#334155] border border-[#CBD5E1] rounded-lg hover:border-[#184285] cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-[#0095D9]" />
                    Sub
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={inn.isComplete}
                  onClick={() => {
                    setEndInningsReason('declared');
                    setEndInningsNote('');
                    setShowEndInningsModal(true);
                  }}
                  className="min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1] rounded-lg hover:border-amber-400 hover:text-amber-700 disabled:opacity-35 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  End Inn
                </button>
                <button
                  type="button"
                  disabled={match.status === 'completed' || match.status === 'no_result'}
                  onClick={() => {
                    setFinishOutcome('no_result');
                    setFinishWinnerId(match.config.teamA.id);
                    setFinishNote('');
                    setShowFinishMatchModal(true);
                  }}
                  className="min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1] rounded-lg hover:border-red-400 hover:text-red-700 disabled:opacity-35 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  End Match
                </button>
              </div>
            </div>
          </section>

          {/* Last Action / Commentary Strip */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs shadow-xs">
            <span className="text-[#334155] font-medium truncate">
              {lastBallSummary?.commentary ?? lastActionLabel}
            </span>
            <span className="font-mono tabular-nums text-[#64748B] shrink-0">
              P&apos;ship {inn.activePartnership?.runs ?? 0}
            </span>
          </div>

          {/* AI Broadcast Commentary Box */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col gap-2.5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E293B]">
                <Mic className="w-3.5 h-3.5 text-[#0095D9]" />
                <span>AI Broadcast Box</span>
                {!isOnline && (
                  <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[10px] font-semibold text-[#475569]">
                    Offline · Paused
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoAiEnabled((v) => !v)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                    autoAiEnabled
                      ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#184285]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#64748B]'
                  }`}
                >
                  Auto Moments: {autoAiEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  disabled={!lastBallSummary || aiLoading}
                  onClick={() =>
                    lastBallSummary &&
                    void triggerAiCommentaryForBall(lastBallSummary, true)
                  }
                  className="px-2.5 py-1 text-[11px] font-bold bg-[#184285] hover:bg-[#256BB2] disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  {aiLoading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  AI Call
                </button>
              </div>
            </div>

            {aiError && (
              <div
                className={`p-2.5 border rounded-xl text-[11px] ${
                  aiOfflineNotice
                    ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {aiError}
              </div>
            )}

            {aiCommentaryFeed.length === 0 ? (
              <p className="text-[11px] text-[#64748B]">
                Boundaries, wickets, milestones, and final overs generate broadcast commentary lines automatically, or tap AI Call for the latest ball.
              </p>
            ) : (
              <div className="flex flex-col gap-2 max-h-40 overflow-y-auto pr-0.5">
                {aiCommentaryFeed.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono font-bold text-[#184285] text-[11px]">
                        {item.overLabel} ({item.ballCode}) · {item.headline}
                      </span>
                      <span className="font-mono text-[10px] text-[#64748B] uppercase">
                        {item.momentType}
                      </span>
                    </div>
                    <p className="text-[#334155] leading-relaxed">{item.line}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Ball-by-Ball Timeline, Compact Scorecard, or Wagon Wheel */}
        <div
          className={`lg:col-span-5 min-w-0 lg:sticky lg:top-[72px] ${
            mobileTab === 'live' ? 'hidden lg:block' : 'block'
          }`}
        >
          {mobileTab === 'wheel' || (mobileTab === 'live' && rightPaneTab === 'wheel') ? (
            <WagonWheelAnalytics
              match={match}
              events={allEvents}
              compact
              onOpenSettings={onOpenMatchSettings}
            />
          ) : mobileTab === 'scorecard' ||
            (mobileTab === 'live' && rightPaneTab === 'scorecard') ? (
            renderCompactScorecard()
          ) : (
            <BallByBallTimeline
              match={match}
              onEditBall={openBallEditor}
              onInsertAt={({ inningsNumber, insertAtInningsIndex, anchorLabel }) =>
                setBallEditorState({
                  mode: 'insert',
                  inningsNumber,
                  insertAtInningsIndex,
                  anchorLabel,
                })
              }
            />
          )}
        </div>
      </div>

      {/* Modal: Confirm Delivery (when appSettings.confirmBalls is ON) */}
      {pendingConfirmPayload && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-sm max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Confirm Delivery?</h3>
              <button
                type="button"
                onClick={() => setPendingConfirmPayload(null)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <div className="p-3 bg-[#F4F6F9] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#1E293B]">
                {describePendingDelivery(pendingConfirmPayload)}
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirmPayload(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = pendingConfirmPayload;
                    setPendingConfirmPayload(null);
                    commitDelivery(p, true);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#184285] hover:bg-[#256BB2] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Record Ball
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Fast 8-Zone Wagon Wheel Picker */}
      {showShotWheelModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => handleCloseShotWheelModal(true)}
          role="dialog"
          aria-modal="true"
          aria-label="8-Zone Wagon Wheel Picker"
        >
          <div
            className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-4 sm:px-5 py-3 bg-[#184285] text-white flex items-center justify-between gap-3 border-b border-[#0095D9]/40">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-base font-bold truncate">
                    {pendingWheelDelivery
                      ? `Select Shot Zone · ${pendingWheelDelivery.runsOffBat ?? 0} Run${
                          (pendingWheelDelivery.runsOffBat ?? 0) === 1 ? '' : 's'
                        }`
                      : 'Pre-Select Shot Zone'}
                  </h3>
                  {pendingWheelDelivery &&
                    (pendingWheelDelivery.runsOffBat === 4 ||
                      pendingWheelDelivery.runsOffBat === 6) && (
                      <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-[#0095D9] text-white shrink-0">
                        {pendingWheelDelivery.runsOffBat === 6 ? 'SIX' : 'FOUR'}
                      </span>
                    )}
                </div>
                <p className="text-[11px] text-[#9BD2E9] truncate mt-0.5">
                  {strikerStats ? strikerStats.player.name : 'Striker'} ·{' '}
                  {isLeftHandedBatter(strikerStats?.player.battingStyle)
                    ? 'Left-Handed'
                    : 'Right-Handed'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCloseShotWheelModal(true)}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-white text-[#184285] hover:bg-[#EFF6FF] text-xs font-bold cursor-pointer shrink-0"
              >
                Done
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-3">
              {pendingWheelDelivery ? (
                <>
                  <ShotZoneWheel
                    mode="instant"
                    value={null}
                    battingStyle={strikerStats?.player.battingStyle}
                    runsHighlight={pendingWheelDelivery.runsOffBat ?? null}
                    onChange={(zone) => {
                      const pending = pendingWheelDelivery;
                      setShowShotWheelModal(false);
                      setPendingWheelDelivery(null);
                      if (pending) {
                        const r = pending.runsOffBat ?? 0;
                        commitDelivery({
                          ...pending,
                          shotZone: zone,
                          shotDistance: zone ? inferShotDistance(r, pending.isAllRun) : null,
                          boundaryType: zone
                            ? inferShotBoundaryType(r, pending.isAllRun)
                            : null,
                        });
                      }
                    }}
                  />

                  <div className="w-full pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#64748B]">
                      Tap any sector to save in 1 tap
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCloseShotWheelModal(true)}
                      className="min-h-[40px] px-4 py-2 text-xs font-bold bg-[#F4F6F9] hover:bg-[#ECEFF3] text-[#184285] border border-[#CBD5E1] rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      Skip / Save Without Zone
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <ShotZoneWheel
                    mode="select"
                    value={queuedShotZone}
                    battingStyle={strikerStats?.player.battingStyle}
                    onChange={(z) => setQueuedShotZone(z)}
                  />
                  <div className="w-full pt-2 border-t border-[#E2E8F0] flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleCloseShotWheelModal(false)}
                      className="min-h-[38px] px-4 py-1.5 text-xs font-bold bg-[#184285] text-white rounded-xl cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: + Runs (5 / 7 / Overthrows) */}
      {showPlusRunsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 pt-4 pb-3 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#1E293B]">
                Overthrows / Other Bat Runs
              </h3>
              <button
                type="button"
                onClick={() => setShowPlusRunsModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#64748B] hover:text-[#1E293B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-2.5">
                {[5, 7, 8].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      commitDelivery({ runsOffBat: r });
                      setShowPlusRunsModal(false);
                    }}
                    className="h-14 font-mono text-xl font-bold bg-[#F4F6F9] text-[#1E293B] border border-[#CBD5E1] rounded-xl hover:border-[#0095D9] hover:bg-[#EFF6FF] cursor-pointer"
                  >
                    {r} Runs
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={customRunsInput}
                  onChange={(e) =>
                    setCustomRunsInput(Math.max(0, parseInt(e.target.value || '0', 10)))
                  }
                  className="w-24 h-12 px-3 font-mono text-lg bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    commitDelivery({ runsOffBat: customRunsInput });
                    setShowPlusRunsModal(false);
                  }}
                  className="flex-1 h-12 font-bold text-sm bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] cursor-pointer"
                >
                  Record {customRunsInput} Runs
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Extras (Wd, NB, B, LB, Penalty) */}
      {extraModalType && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 pt-4 pb-3 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#1E293B] truncate">
                {extraModalType === 'wide'
                  ? `Wide Ball (${wideBase} + Runs Ran)`
                  : extraModalType === 'noball'
                    ? `No-Ball (${nbBase} + Bat or Byes/Leg-Byes)`
                    : extraModalType === 'bye'
                      ? 'Byes'
                      : extraModalType === 'legbye'
                        ? 'Leg-Byes'
                        : 'Penalty Runs'}
              </h3>
              <button
                type="button"
                onClick={() => setExtraModalType(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#64748B] hover:text-[#1E293B] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">

            {extraModalType === 'wide' && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {[0, 1, 2, 3, 4].map((ran) => (
                  <button
                    key={ran}
                    type="button"
                    onClick={() => {
                      commitDelivery({ extraType: 'wide', extraRuns: wideBase + ran });
                      setExtraModalType(null);
                    }}
                    className="h-14 font-mono text-sm font-bold bg-[#475569] hover:bg-[#334155] text-white rounded-xl cursor-pointer"
                  >
                    {ran === 0 ? `Wd (${wideBase})` : `Wd + ${ran}`}
                  </button>
                ))}
              </div>
            )}

            {(extraModalType === 'bye' || extraModalType === 'legbye') && (
              <div className="grid grid-cols-5 gap-2.5">
                {[1, 2, 3, 4, 5].map((runs) => (
                  <button
                    key={runs}
                    type="button"
                    onClick={() => {
                      commitDelivery({ extraType: extraModalType, extraRuns: runs });
                      setExtraModalType(null);
                    }}
                    className="h-14 font-mono text-base font-bold bg-[#475569] hover:bg-[#334155] text-white rounded-xl cursor-pointer"
                  >
                    {runs}
                    {extraModalType === 'bye' ? 'B' : 'LB'}
                  </button>
                ))}
              </div>
            )}

            {extraModalType === 'noball' && (
              <div className="flex flex-col gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#64748B] mb-2">Runs off Bat</div>
                  <div className="grid grid-cols-6 gap-2">
                    {[0, 1, 2, 3, 4, 6].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setNbBatRuns(r);
                          if (r > 0) {
                            setNbExtraKind('none');
                            setNbOtherRuns(0);
                          }
                        }}
                        className={`h-12 font-mono text-base font-bold rounded-xl border cursor-pointer ${
                          nbBatRuns === r
                            ? 'bg-[#10B981] text-white border-[#10B981]'
                            : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#64748B] mb-2">
                    Or Byes / Leg-Byes on No-Ball
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(['none', 'bye', 'legbye'] as NoballExtraKind[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setNbExtraKind(k);
                          if (k !== 'none') {
                            setNbBatRuns(0);
                            if (nbOtherRuns === 0) setNbOtherRuns(1);
                          } else {
                            setNbOtherRuns(0);
                          }
                        }}
                        className={`min-h-[40px] px-3 text-xs font-semibold rounded-lg border cursor-pointer ${
                          nbExtraKind === k
                            ? 'bg-[#184285] text-white border-[#184285]'
                            : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                        }`}
                      >
                        {k === 'none' ? 'Bat Only' : k === 'bye' ? 'Byes' : 'Leg-Byes'}
                      </button>
                    ))}
                    {nbExtraKind !== 'none' && (
                      <div className="flex items-center gap-1.5 ml-auto">
                        {[1, 2, 3, 4].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setNbOtherRuns(r)}
                            className={`h-10 w-10 font-mono text-xs font-bold rounded-lg border cursor-pointer ${
                              nbOtherRuns === r
                                ? 'bg-[#184285] text-white border-[#184285]'
                                : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1]'
                            }`}
                          >
                            +{r}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    commitDelivery({
                      extraType: 'noball',
                      runsOffBat: nbBatRuns,
                      extraRuns: nbBase + (nbExtraKind !== 'none' ? nbOtherRuns : 0),
                      noballExtraKind: nbExtraKind,
                    });
                    setExtraModalType(null);
                  }}
                  className="h-12 font-bold text-sm bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] cursor-pointer"
                >
                  Record {nbBase}NB
                  {nbBatRuns > 0
                    ? ` + ${nbBatRuns} off bat`
                    : nbExtraKind !== 'none' && nbOtherRuns > 0
                      ? ` + ${nbOtherRuns}${nbExtraKind === 'bye' ? 'B' : 'LB'}`
                      : ''}{' '}
                  (Free Hit Next)
                </button>
              </div>
            )}

            {extraModalType === 'penalty' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="text-[#64748B] font-semibold">Penalty Runs</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={penaltyRunsInput}
                      onChange={(e) =>
                        setPenaltyRunsInput(Math.max(1, parseInt(e.target.value || '5', 10)))
                      }
                      className="h-11 px-3 font-mono text-base bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="text-[#64748B] font-semibold">Reason</span>
                    <input
                      type="text"
                      value={penaltyReasonInput}
                      onChange={(e) => setPenaltyReasonInput(e.target.value)}
                      className="h-11 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    commitDelivery({
                      extraType: 'penalty',
                      extraRuns: penaltyRunsInput,
                      penaltyReason: penaltyReasonInput,
                    });
                    setExtraModalType(null);
                  }}
                  className="h-12 font-bold text-sm bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] cursor-pointer"
                >
                  Award +{penaltyRunsInput} Penalty Runs
                </button>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Wicket Dismissal & Incoming Batter */}
      {showWicketModal && (
        <WicketModal
          config={match.config}
          inn={inn}
          strikerId={effectiveStrikerId}
          nonStrikerId={effectiveNonStrikerId}
          bowlerId={effectiveBowlerId}
          catchRuleVersion={match.config.catchRuleVersion}
          onClose={() => setShowWicketModal(false)}
          onConfirm={(payload) => commitDelivery(payload)}
          onAddSquadPlayer={(teamId, player) => {
            onAddSquadPlayer?.(teamId, player);
          }}
        />
      )}

      {/* Modal: Bowler Selection (Blocking Consecutive Overs & Quota Limits) */}
      {showBowlerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold">Select Bowler</h3>
                <p className="text-[11px] text-[#9BD2E9]">
                  Max {inn.maxOversPerBowler} overs per bowler · Consecutive overs blocked
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBowlerModal(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-white/85 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll">
              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl bg-white overflow-hidden">
                {inn.bowlers.map((bw) => {
                  const disabled = !bw.canBowlNextOver;
                  const selected = bw.playerId === effectiveBowlerId;
                  return (
                    <button
                      key={bw.playerId}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onSelectBowler(bw.playerId);
                        setShowBowlerModal(false);
                      }}
                      className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        selected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#1E293B] truncate">
                          {bw.player.name}
                          <span className="text-xs font-mono text-[#64748B]">
                            {getPlayerRoleTags(inn.bowlingTeam, bw.playerId)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
                          {disabled
                            ? bw.ineligibleReason
                            : `${Math.floor(bw.quotaRemainingBalls / 6)}.${bw.quotaRemainingBalls % 6} ov remaining`}
                        </div>
                      </div>
                      <div className="font-mono tabular-nums text-xs text-right shrink-0">
                        <div className="text-[#1E293B] font-bold">
                          {bw.oversDisplay}–{bw.maidens}–{bw.runsConceded}–{bw.wickets}
                        </div>
                        <div className="text-[#64748B]">Econ {bw.economy.toFixed(2)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Retire Batter */}
      {showRetireModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Retire Batter</h3>
              <button
                type="button"
                onClick={() => setShowRetireModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['retired_hurt', 'Retired Hurt (Not Out)'],
                    ['retired_out', 'Retired Out (Wicket)'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRetireKind(k)}
                    className={`min-h-[44px] px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                      retireKind === k
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="flex flex-col gap-1 text-xs">
                <span className="text-[#64748B] font-semibold">Batter Retiring</span>
                <select
                  value={retireEnd}
                  onChange={(e) =>
                    setRetireEnd(e.target.value as 'striker' | 'non_striker')
                  }
                  className="h-11 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                >
                  <option value="striker">
                    Striker: {strikerStats?.player.name ?? '—'}
                  </option>
                  <option value="non_striker">
                    Non-Striker: {nonStrikerStats?.player.name ?? '—'}
                  </option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="text-[#64748B] font-semibold">Incoming Batter</span>
                <select
                  value={retireIncomingId}
                  onChange={(e) => setRetireIncomingId(e.target.value)}
                  className="h-11 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                >
                  <option value="">Auto (Next available batter)</option>
                  {inn.availableBatters.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={handleConfirmRetire}
                className="h-12 font-bold text-sm bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] cursor-pointer"
              >
                Confirm Retirement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: DLS / Revised Target */}
      {showDlsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">DLS / Revised Target</h3>
              <button
                type="button"
                onClick={() => setShowDlsModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <label className="flex items-center justify-between p-3 bg-[#F4F6F9] border border-[#E2E8F0] rounded-xl cursor-pointer">
                <span className="text-xs font-semibold text-[#1E293B]">
                  Enable DLS Override (2nd Innings)
                </span>
                <input
                  type="checkbox"
                  checked={dlsEnabled}
                  onChange={(e) => setDlsEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#184285]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[#64748B] font-semibold">Revised Overs</span>
                  <input
                    type="number"
                    min={1}
                    max={match.config.totalOvers}
                    value={dlsOvers}
                    onChange={(e) =>
                      setDlsOvers(Math.max(1, parseInt(e.target.value || '1', 10)))
                    }
                    className="h-11 px-3 font-mono text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[#64748B] font-semibold">Revised Target</span>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={dlsTarget}
                    onChange={(e) =>
                      setDlsTarget(Math.max(1, parseInt(e.target.value || '1', 10)))
                    }
                    className="h-11 px-3 font-mono text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1 text-xs">
                <span className="text-[#64748B] font-semibold">Reason / Note</span>
                <input
                  type="text"
                  placeholder="Rain interruption"
                  value={dlsNote}
                  onChange={(e) => setDlsNote(e.target.value)}
                  className="h-11 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                />
              </label>

              <div className="p-3 bg-[#F4F6F9] border border-[#E2E8F0] rounded-xl text-[11px] font-mono tabular-nums text-[#475569] flex items-center justify-between gap-2">
                <span>
                  Bowler cap: {Math.min(match.config.maxOversPerBowler, dlsOvers, Math.ceil(dlsOvers / 5))} ov/bowler
                </span>
                <span>
                  {dlsOvers * 6 - (match.inningsMap[2]?.legalBalls ?? 0) > 0
                    ? `Proj. RRR ${(
                        (Math.max(0, dlsTarget - (match.inningsMap[2]?.runs ?? 0)) /
                          (dlsOvers * 6 - (match.inningsMap[2]?.legalBalls ?? 0))) *
                        6
                      ).toFixed(2)}`
                    : 'Overs complete'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleSaveDls}
                className="h-12 font-bold text-sm bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] cursor-pointer"
              >
                Apply DLS Target
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Impact / Substitute Player */}
      {showSubModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Activate Impact / Substitute</h3>
              <button
                type="button"
                onClick={() => setShowSubModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              {[inn.battingTeam, inn.bowlingTeam].map((t) =>
                (t.substitutes ?? []).length > 0 ? (
                  <div key={t.id} className="flex flex-col gap-2">
                    <div className="text-xs font-bold text-[#475569]">{t.name} Bench</div>
                    {(t.substitutes ?? []).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          onActivateSubstitute(t.id, sub.id);
                          setShowSubModal(false);
                        }}
                        className="min-h-[48px] px-4 flex items-center justify-between bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl hover:border-[#0095D9] text-left cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#1E293B]">
                            {sub.name}
                          </div>
                          <div className="text-[11px] text-[#64748B] capitalize">
                            {sub.role.replace('_', ' ')}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#184285]">
                          <UserCheck className="w-4 h-4 text-[#0095D9]" />
                          Sub In
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Active Batters */}
      {showBattersModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Select Batters at Crease</h3>
              <button
                type="button"
                onClick={() => setShowBattersModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <div className="flex flex-col gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[#64748B] font-semibold">Striker *</span>
                  <select
                    value={modalStrikerId}
                    onChange={(e) => setModalStrikerId(e.target.value)}
                    className="h-11 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                  >
                    {inn.battingTeam.players.map((p) => {
                      const st = inn.batters.find((b) => b.playerId === p.id);
                      const disabled = st?.status === 'out' || p.id === modalNonStrikerId;
                      return (
                        <option key={p.id} value={p.id} disabled={disabled}>
                          {p.name}
                          {getPlayerRoleTags(inn.battingTeam, p.id)} ({st?.runs ?? 0})
                        </option>
                      );
                    })}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[#64748B] font-semibold">Non-Striker</span>
                  <select
                    value={modalNonStrikerId}
                    onChange={(e) => setModalNonStrikerId(e.target.value)}
                    className="h-11 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                  >
                    {inn.battingTeam.players.map((p) => {
                      const st = inn.batters.find((b) => b.playerId === p.id);
                      const disabled = st?.status === 'out' || p.id === modalStrikerId;
                      return (
                        <option key={p.id} value={p.id} disabled={disabled}>
                          {p.name}
                          {getPlayerRoleTags(inn.battingTeam, p.id)} ({st?.runs ?? 0})
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (modalStrikerId && modalNonStrikerId && modalStrikerId !== modalNonStrikerId) {
                    onSelectBatters(modalStrikerId, modalNonStrikerId);
                    setShowBattersModal(false);
                  }
                }}
                className="h-12 font-bold text-sm bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] cursor-pointer"
              >
                Update Crease Pair
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Unified Ball Editor & Insert Ball */}
      {ballEditorState && (
        <BallEditorModal
          mode={ballEditorState.mode}
          config={match.config}
          allEvents={allEvents}
          inningsNumber={
            ballEditorState.mode === 'edit'
              ? ballEditorState.event.innings
              : ballEditorState.inningsNumber
          }
          editingEvent={
            ballEditorState.mode === 'edit' ? ballEditorState.event : null
          }
          initialInsertIndex={
            ballEditorState.mode === 'insert'
              ? ballEditorState.insertAtInningsIndex
              : undefined
          }
          anchorLabel={
            ballEditorState.mode === 'insert'
              ? ballEditorState.anchorLabel
              : undefined
          }
          onClose={() => setBallEditorState(null)}
          onSaveEdit={({ eventId, patch, moveToInningsIndex }) => {
            onEditEvent(eventId, patch, true, moveToInningsIndex);
            setBallEditorState(null);
          }}
          onInsert={({ innings, insertAtInningsIndex, payload }) => {
            onInsertEvent({
              innings,
              insertAtInningsIndex,
              payload,
              recomputeDownstreamStrike: true,
            });
            setBallEditorState(null);
          }}
          onDelete={(eventId) => {
            onDeleteEvent(eventId, true);
            setBallEditorState(null);
          }}
        />
      )}

      {/* Modal: Match Actions Menu */}
      {showMatchActions && (
        <MatchActionsModal
          match={match}
          hasSubstitutes={hasSubstitutes}
          tournamentContext={tournamentContext}
          onClose={() => setShowMatchActions(false)}
          onSwapStrike={onSwapStrike}
          onOpenRetireBatter={() => {
            setRetireEnd('striker');
            setRetireKind('retired_hurt');
            setRetireIncomingId('');
            setShowRetireModal(true);
          }}
          onOpenDlsTarget={() => setShowDlsModal(true)}
          onOpenChangeBowler={() => setShowBowlerModal(true)}
          onOpenEditBatters={() => {
            setModalStrikerId(effectiveStrikerId);
            setModalNonStrikerId(effectiveNonStrikerId);
            setShowBattersModal(true);
          }}
          onOpenEditLineups={() => setShowLineupModal(true)}
          onOpenMatchSettings={onOpenMatchSettings}
          onOpenImpactSub={() => setShowSubModal(true)}
          onOpenInsertBall={() =>
            setBallEditorState({
              mode: 'insert',
              inningsNumber: inn.inningsNumber,
              insertAtInningsIndex: inn.ballSummaries.length,
              anchorLabel: `${inn.nextOver}.${inn.nextBallInOver}`,
            })
          }
          onOpenEndInnings={() => {
            setEndInningsReason('declared');
            setEndInningsNote('');
            setShowEndInningsModal(true);
          }}
          onOpenFinishMatch={() => {
            setFinishOutcome('no_result');
            setFinishWinnerId(match.config.teamA.id);
            setFinishNote('');
            setShowFinishMatchModal(true);
          }}
          onStartNextInnings={() => setConfirmStartNextModal(true)}
          onStartSuperOver={onStartSuperOver}
          onSplitTiePoints={() => setConfirmSplitTieModal(true)}
          onOpenDeleteMatch={onDeleteMatch}
          onOpenBroadcastSync={onOpenBroadcastSync}
        />
      )}

      {/* Modal: Edit Lineups */}
      {showLineupModal && (
        <LineupEditorModal
          match={match}
          initialTeamId={inn.battingTeam.id}
          onClose={() => setShowLineupModal(false)}
          onSaveLineup={(params) => {
            onUpdateTeamLineup(params);
            setShowLineupModal(false);
          }}
        />
      )}

      {/* Confirmation: Start 2nd Innings / Super Over Chase */}
      {confirmStartNextModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {match.status === 'super_over_break'
                  ? 'Start Super Over Chase?'
                  : 'Start 2nd Innings?'}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmStartNextModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <p className="text-xs text-[#475569] leading-relaxed">
                {inn.battingTeam.shortCode} finished on{' '}
                <strong className="text-[#1E293B] font-mono">
                  {inn.runs}/{inn.wickets}
                </strong>{' '}
                ({inn.oversDisplay} ov). The chase target will be set to{' '}
                <strong className="text-[#184285] font-mono">{inn.runs + 1}</strong>.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmStartNextModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmStartNextModal(false);
                    onStartNextInnings();
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#184285] rounded-lg hover:bg-[#256BB2] cursor-pointer"
                >
                  Confirm &amp; Start
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation: End Innings Early */}
      {showEndInningsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                End {inn.battingTeam.shortCode} Innings Early?
              </h3>
              <button
                type="button"
                onClick={() => setShowEndInningsModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <p className="text-xs text-[#475569]">
                Current score:{' '}
                <span className="font-mono font-bold text-[#1E293B]">
                  {inn.runs}/{inn.wickets} ({inn.oversDisplay} ov)
                </span>
                . Confirm how this innings is being closed (undoable).
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['declared', 'Declared'],
                    ['forfeited', 'Forfeited'],
                    ['abandoned', 'Abandoned'],
                  ] as const
                ).map(([reason, label]) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setEndInningsReason(reason)}
                    className={`min-h-[40px] px-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                      endInningsReason === reason
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Optional note (e.g. captain declaration)"
                value={endInningsNote}
                onChange={(e) => setEndInningsNote(e.target.value)}
                className="h-10 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEndInningsModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEndInningsModal(false);
                    onEndInningsEarly(
                      inn.inningsNumber,
                      endInningsReason,
                      endInningsNote.trim() || undefined
                    );
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-amber-600 rounded-lg hover:bg-amber-700 cursor-pointer"
                >
                  Confirm End Innings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation: Split Tie Points */}
      {confirmSplitTieModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Finalize Match as Tie (Split Points)?
              </h3>
              <button
                type="button"
                onClick={() => setConfirmSplitTieModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <p className="text-xs text-[#475569] leading-relaxed">
                This finalizes the match as a Tie without playing a Super Over and awards 1 point each in tournament standings. Undo remains available.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSplitTieModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSplitTieModal(false);
                    onResolveTieSplitPoints();
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-amber-600 rounded-lg hover:bg-amber-700 cursor-pointer"
                >
                  Confirm Split Points
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation: Finish / Abandon Match */}
      {showFinishMatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#E14B5A] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Finish or Abandon Match?
              </h3>
              <button
                type="button"
                onClick={() => setShowFinishMatchModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFinishOutcome('no_result')}
                  className={`min-h-[42px] px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    finishOutcome === 'no_result'
                      ? 'bg-[#184285] text-white border-[#184285]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                  }`}
                >
                  No Result / Rain
                </button>
                <button
                  type="button"
                  onClick={() => setFinishOutcome('winner')}
                  className={`min-h-[42px] px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    finishOutcome === 'winner'
                      ? 'bg-[#184285] text-white border-[#184285]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                  }`}
                >
                  Award Winner
                </button>
              </div>
              {finishOutcome === 'winner' && (
                <select
                  value={finishWinnerId}
                  onChange={(e) => setFinishWinnerId(e.target.value)}
                  className="h-10 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                >
                  <option value={match.config.teamA.id}>{match.config.teamA.name}</option>
                  <option value={match.config.teamB.id}>{match.config.teamB.name}</option>
                </select>
              )}
              <input
                type="text"
                placeholder={
                  finishOutcome === 'no_result'
                    ? 'Reason (e.g. Match abandoned due to wet outfield)'
                    : 'Result summary (e.g. Awarded by DLS par score)'
                }
                value={finishNote}
                onChange={(e) => setFinishNote(e.target.value)}
                className="h-10 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFinishMatchModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFinishMatchModal(false);
                    onFinishMatch(
                      finishOutcome,
                      finishOutcome === 'winner' ? finishWinnerId : null,
                      finishNote.trim() || undefined
                    );
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#E14B5A] rounded-lg hover:bg-[#DC2626] cursor-pointer"
                >
                  Confirm Finish Match
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
