import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Flag,
  Minus,
  Plus,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import {
  formatDismissalText,
  getResolvedMatchRules,
  validateDeliveryEvent,
} from '../engine/cricketEngine';
import { DISMISSAL_META } from '../engine/formats';
import { getPlayerRoleTags } from '../engine/seed';
import { RecordDeliveryPayload } from '../engine/store';
import {
  CatchRuleVersion,
  DismissalType,
  ExtraType,
  InningsState,
  MatchConfig,
  NoballExtraKind,
  Player,
} from '../engine/types';

const BOWLER_DISMISSALS: DismissalType[] = [
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'hit_wicket',
];

const NON_BOWLER_DISMISSALS: DismissalType[] = [
  'run_out',
  'retired_hurt',
  'retired_out',
  'obstructing_field',
  'timed_out',
];

type DeliveryContextKind = 'none' | 'wide' | 'noball' | 'bye' | 'legbye';

interface WicketModalProps {
  config: MatchConfig;
  inn: InningsState;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  catchRuleVersion: CatchRuleVersion;
  onClose: () => void;
  onConfirm: (payload: Partial<RecordDeliveryPayload>) => void;
  onAddSquadPlayer: (teamId: string, player: Player) => void;
}

export const WicketModal: React.FC<WicketModalProps> = ({
  config,
  inn,
  strikerId,
  nonStrikerId,
  bowlerId,
  catchRuleVersion,
  onClose,
  onConfirm,
  onAddSquadPlayer,
}) => {
  const rules = useMemo(() => getResolvedMatchRules(config), [config]);
  const isFinalOver = inn.nextOver + 1 >= inn.totalOversAllowed;
  const wideBase = isFinalOver ? rules.wideFinalOverValue : rules.wideValue;
  const nbBase = isFinalOver ? rules.noballFinalOverValue : rules.noballValue;

  const defaultWicketkeeper = useMemo(
    () =>
      inn.bowlingTeam.players.find(
        (p) =>
          p.id === inn.bowlingTeam.wicketkeeperId ||
          p.isWicketkeeper ||
          p.role === 'keeper'
      ) ?? null,
    [inn.bowlingTeam]
  );

  const [wicketType, setWicketType] = useState<DismissalType>(
    inn.isFreeHit ? 'run_out' : 'caught'
  );
  const [deliveryKind, setDeliveryKind] = useState<DeliveryContextKind>('none');
  const [nbExtraKind, setNbExtraKind] = useState<NoballExtraKind>('none');
  const [runsCompleted, setRunsCompleted] = useState<number>(0);
  const [dismissedEnd, setDismissedEnd] = useState<'striker' | 'non_striker'>(
    'striker'
  );
  const [fielderId, setFielderId] = useState<string>('');
  const [crossingsCompleted, setCrossingsCompleted] = useState<boolean>(false);
  const [incomingBatterId, setIncomingBatterId] = useState<string>('');

  // Quick-add player inline state
  const [showQuickAdd, setShowQuickAdd] = useState<boolean>(false);
  const [quickAddName, setQuickAddName] = useState<string>('');
  const [quickAddRole, setQuickAddRole] = useState<Player['role']>('batter');

  const meta = DISMISSAL_META[wicketType];

  const strikerObj = useMemo(
    () => inn.battingTeam.players.find((p) => p.id === strikerId),
    [inn.battingTeam.players, strikerId]
  );
  const nonStrikerObj = useMemo(
    () => inn.battingTeam.players.find((p) => p.id === nonStrikerId),
    [inn.battingTeam.players, nonStrikerId]
  );
  const bowlerObj = useMemo(
    () => inn.bowlingTeam.players.find((p) => p.id === bowlerId),
    [inn.bowlingTeam.players, bowlerId]
  );

  const isNonBallAdministrative =
    wicketType === 'retired_hurt' ||
    wicketType === 'retired_out' ||
    wicketType === 'timed_out';

  const supportsRunsAndExtras =
    wicketType === 'run_out' || wicketType === 'obstructing_field';

  const showsFielderRow =
    wicketType === 'caught' ||
    wicketType === 'run_out' ||
    wicketType === 'stumped';

  const isAllOutWicket =
    meta.countsAsTeamWicket && inn.wickets + 1 >= inn.maxWickets;

  const effectiveDismissedEnd: 'striker' | 'non_striker' = meta.canDismissNonStriker
    ? dismissedEnd
    : 'striker';

  const dismissedPlayerId =
    effectiveDismissedEnd === 'non_striker' ? nonStrikerId : strikerId;

  // Eligible incoming batters (yet_to_bat or retired_hurt)
  const eligibleIncoming = useMemo(() => {
    return inn.battingTeam.players
      .filter((p) => {
        if (p.id === strikerId || p.id === nonStrikerId) return false;
        const st = inn.batters.find((b) => b.playerId === p.id);
        if (!st) return true;
        return st.status === 'yet_to_bat' || st.status === 'retired_hurt';
      })
      .map((p) => {
        const st = inn.batters.find((b) => b.playerId === p.id);
        return {
          player: p,
          isRetiredHurtReturn: st?.status === 'retired_hurt',
        };
      });
  }, [inn.battingTeam.players, inn.batters, strikerId, nonStrikerId]);

  const handleSelectDismissal = (next: DismissalType) => {
    const nextMeta = DISMISSAL_META[next];
    if (inn.isFreeHit && !nextMeta.allowedOnFreeHit) return;
    setWicketType(next);

    if (!nextMeta.canDismissNonStriker) {
      setDismissedEnd('striker');
    }

    // Reconcile delivery context if switching to an incompatible dismissal
    if (
      next === 'retired_hurt' ||
      next === 'retired_out' ||
      next === 'timed_out'
    ) {
      setDeliveryKind('none');
      setRunsCompleted(0);
      setNbExtraKind('none');
      setFielderId('');
      setCrossingsCompleted(false);
    } else {
      if (deliveryKind === 'wide' && !nextMeta.allowedOnWide) {
        setDeliveryKind('none');
      }
      if (deliveryKind === 'noball' && !nextMeta.allowedOnNoBall) {
        setDeliveryKind('none');
      }
      if (
        (deliveryKind === 'bye' || deliveryKind === 'legbye') &&
        next !== 'run_out' &&
        next !== 'obstructing_field'
      ) {
        setDeliveryKind('none');
      }
      if (next !== 'run_out' && next !== 'obstructing_field') {
        setRunsCompleted(0);
        setNbExtraKind('none');
      }
    }

    // Default fielder & crossing cleanly per dismissal
    if (next === 'stumped') {
      setFielderId(defaultWicketkeeper?.id ?? '');
      setCrossingsCompleted(false);
    } else if (next === 'caught') {
      setCrossingsCompleted(false);
      if (fielderId === defaultWicketkeeper?.id && wicketType === 'stumped') {
        setFielderId('');
      }
    } else if (next !== 'run_out') {
      setFielderId('');
      if (!nextMeta.supportsCrossing) {
        setCrossingsCompleted(false);
      }
    }
  };

  const handleSelectDeliveryKind = (nextKind: DeliveryContextKind) => {
    if (nextKind === 'wide' && !meta.allowedOnWide) return;
    if (nextKind === 'noball' && !meta.allowedOnNoBall) return;
    if (
      (nextKind === 'bye' || nextKind === 'legbye') &&
      !supportsRunsAndExtras
    ) {
      return;
    }
    setDeliveryKind(nextKind);
    if (
      (nextKind === 'bye' || nextKind === 'legbye') &&
      runsCompleted < 1
    ) {
      setRunsCompleted(1);
    }
  };

  // Build delivery payload numbers from current UI state
  const computedDeliveryFields = useMemo(() => {
    const activeExtraType: ExtraType = isNonBallAdministrative
      ? 'none'
      : deliveryKind;
    let runsOffBat = 0;
    let extraRuns = 0;
    let noballExtraKind: NoballExtraKind | undefined = undefined;

    if (supportsRunsAndExtras) {
      const completed = Math.max(0, runsCompleted);
      if (activeExtraType === 'none') {
        runsOffBat = completed;
      } else if (activeExtraType === 'wide') {
        extraRuns = wideBase + completed;
      } else if (activeExtraType === 'noball') {
        noballExtraKind = nbExtraKind;
        if (nbExtraKind === 'none') {
          runsOffBat = completed;
          extraRuns = nbBase;
        } else {
          runsOffBat = 0;
          extraRuns = nbBase + completed;
        }
      } else {
        // bye or legbye
        extraRuns = Math.max(1, completed);
      }
    } else if (!isNonBallAdministrative) {
      if (activeExtraType === 'wide') {
        extraRuns = wideBase;
      } else if (activeExtraType === 'noball') {
        extraRuns = nbBase;
        noballExtraKind = 'none';
      }
    }

    const effectiveFielderId = showsFielderRow ? fielderId || null : null;

    return {
      extraType: activeExtraType,
      extraRuns,
      runsOffBat,
      noballExtraKind,
      fielderId: effectiveFielderId,
    };
  }, [
    isNonBallAdministrative,
    deliveryKind,
    supportsRunsAndExtras,
    runsCompleted,
    wideBase,
    nbBase,
    nbExtraKind,
    showsFielderRow,
    fielderId,
  ]);

  const validation = useMemo(() => {
    return validateDeliveryEvent(
      {
        extraType: computedDeliveryFields.extraType,
        extraRuns: computedDeliveryFields.extraRuns,
        runsOffBat: computedDeliveryFields.runsOffBat,
        wicketType,
        dismissedPlayerId,
        fielderId: computedDeliveryFields.fielderId,
        bowlerId,
        strikerId,
        nonStrikerId,
        noballExtraKind: computedDeliveryFields.noballExtraKind,
      },
      inn
    );
  }, [
    computedDeliveryFields,
    wicketType,
    dismissedPlayerId,
    bowlerId,
    strikerId,
    nonStrikerId,
    inn,
  ]);

  const previewDismissalText = useMemo(() => {
    return formatDismissalText(
      {
        eventId: 'preview',
        matchId: config.matchId,
        innings: inn.inningsNumber,
        over: inn.nextOver,
        ballInOver: inn.nextBallInOver,
        strikerId,
        nonStrikerId,
        bowlerId,
        runsOffBat: computedDeliveryFields.runsOffBat,
        extraType: computedDeliveryFields.extraType,
        extraRuns: computedDeliveryFields.extraRuns,
        noballExtraKind: computedDeliveryFields.noballExtraKind,
        wicketType,
        dismissedPlayerId,
        fielderId: computedDeliveryFields.fielderId,
        shotZone: null,
        isLegalDelivery:
          computedDeliveryFields.extraType !== 'wide' &&
          computedDeliveryFields.extraType !== 'noball' &&
          !isNonBallAdministrative,
        crossingsCompleted: meta.supportsCrossing
          ? crossingsCompleted
          : undefined,
        timestamp: '',
      },
      inn.bowlingTeam
    );
  }, [
    config.matchId,
    inn.inningsNumber,
    inn.nextOver,
    inn.nextBallInOver,
    inn.bowlingTeam,
    strikerId,
    nonStrikerId,
    bowlerId,
    computedDeliveryFields,
    wicketType,
    dismissedPlayerId,
    meta.supportsCrossing,
    crossingsCompleted,
  ]);

  // Next-ball end placement preview for Run Out / Obs. Field / Caught
  const endVacatedPreview = useMemo(() => {
    if (wicketType === 'caught') {
      if (catchRuleVersion === 'modern_2022') {
        return 'Incoming batter takes Strike (MCC 2022+)';
      }
      return crossingsCompleted
        ? 'Crossed — Incoming batter goes to Non-Striker end'
        : 'Incoming batter takes Strike';
    }
    if (wicketType === 'run_out' || wicketType === 'obstructing_field') {
      const posStriker = crossingsCompleted ? nonStrikerId : strikerId;
      const vacatedIsStriker = dismissedPlayerId === posStriker;
      return vacatedIsStriker
        ? 'Incoming batter takes Strike'
        : 'Incoming batter goes to Non-Striker end';
    }
    return null;
  }, [
    wicketType,
    catchRuleVersion,
    crossingsCompleted,
    nonStrikerId,
    strikerId,
    dismissedPlayerId,
  ]);

  const handleQuickAddSubmit = () => {
    const trimmed = quickAddName.trim();
    if (!trimmed) return;
    const parts = trimmed.split(/\s+/);
    const shortName =
      parts.length >= 2
        ? `${parts[0][0].toUpperCase()}. ${parts.slice(1).join(' ')}`
        : trimmed;
    const newId = `${inn.battingTeam.id}_qa_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const newPlayer: Player = {
      id: newId,
      name: trimmed,
      shortName,
      role: quickAddRole,
      battingStyle: 'RHB',
    };
    onAddSquadPlayer(inn.battingTeam.id, newPlayer);
    setIncomingBatterId(newId);
    setQuickAddName('');
    setShowQuickAdd(false);
  };

  const handleDone = () => {
    if (!validation.valid) return;
    onConfirm({
      runsOffBat: computedDeliveryFields.runsOffBat,
      extraType: computedDeliveryFields.extraType,
      extraRuns: computedDeliveryFields.extraRuns,
      noballExtraKind: computedDeliveryFields.noballExtraKind,
      wicketType,
      dismissedPlayerId,
      fielderId: computedDeliveryFields.fielderId,
      crossingsCompleted: meta.supportsCrossing ? crossingsCompleted : undefined,
      incomingBatterId: isAllOutWicket ? null : incomingBatterId || null,
    });
    onClose();
  };

  const isCaughtAndBowled =
    wicketType === 'caught' && Boolean(bowlerId) && fielderId === bowlerId;

  const totalBallRuns =
    computedDeliveryFields.runsOffBat + computedDeliveryFields.extraRuns;

  const minRuns =
    deliveryKind === 'bye' || deliveryKind === 'legbye' ? 1 : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Wicket Dismissal"
    >
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-[#E2E8F0] bg-[#F4F6F9] text-[#1E293B] flex flex-col max-h-[88dvh] min-h-0">
        {/* Sahir Associates Royal-Blue Header: Cancel | Wicket | Done */}
        <header className="bg-[#184285] text-white px-4 sm:px-5 h-14 shrink-0 flex items-center justify-between border-b border-[#0095D9]/40">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-2 text-sm font-semibold text-white/90 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>

          <div className="text-center min-w-0 px-2">
            <div className="flex items-center justify-center gap-2">
              <h2 className="font-display text-base font-bold tracking-tight text-white">
                Wicket
              </h2>
              {inn.isFreeHit && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#E14B5A] text-white whitespace-nowrap">
                  Free Hit
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono tabular-nums text-[#9BD2E9] leading-none mt-0.5 truncate">
              Over {inn.nextOver}.{inn.nextBallInOver} · {bowlerObj?.shortName ?? 'Bowler'} to{' '}
              {strikerObj?.shortName ?? 'Striker'}
            </p>
          </div>

          <button
            type="button"
            disabled={!validation.valid}
            onClick={handleDone}
            className="min-h-[40px] px-3.5 py-1.5 text-sm font-bold text-[#070E1A] bg-[#9BD2E9] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </header>

        {/* Daylight Scoresheet Body */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll touch-pan-y p-3.5 sm:p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3.5">
          {/* Free Hit Alert Banner */}
          {inn.isFreeHit && (
            <div className="shrink-0 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Free Hit Protection Active:</span>{' '}
                Bowler-credited dismissals (Bowled, Caught, LBW, Stumped, Hit Wicket) are disabled. Only Run Out, Obstructing Field, Retired, or Timed Out can be recorded.
              </div>
            </div>
          )}

          {/* Live Dismissal Preview Strip */}
          <div className="shrink-0 bg-white border border-[#E2E8F0] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Scorecard Entry Preview
              </div>
              <div className="text-sm font-bold text-[#1E293B] truncate">
                {effectiveDismissedEnd === 'non_striker'
                  ? nonStrikerObj?.shortName ?? 'Non-Striker'
                  : strikerObj?.shortName ?? 'Striker'}{' '}
                <span className="font-semibold text-[#E14B5A]">
                  {previewDismissalText}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-mono tabular-nums font-bold bg-[#184285]/10 text-[#184285]">
                {meta.countsAsTeamWicket
                  ? `Wkt #${inn.wickets + 1}`
                  : 'Not Out (Ret.)'}
              </span>
              {totalBallRuns > 0 && (
                <div className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
                  +{totalBallRuns} run{totalBallRuns === 1 ? '' : 's'}
                </div>
              )}
            </div>
          </div>

          {/* Section 1: Dismissal Type Selector (All 10 Types) */}
          <section className="shrink-0 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Dismissal Type
              </span>
              <span className="text-[11px] font-semibold text-[#0095D9]">
                {meta.creditedToBowler ? 'Credited to Bowler' : meta.countsAsTeamWicket ? 'Non-Bowler Wicket' : 'No Team Wicket'}
              </span>
            </div>

            <div className="p-3 flex flex-col gap-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
                  Bowler Credited
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {BOWLER_DISMISSALS.map((dt) => {
                    const dtMeta = DISMISSAL_META[dt];
                    const blockedByFreeHit = inn.isFreeHit && !dtMeta.allowedOnFreeHit;
                    const active = wicketType === dt;
                    return (
                      <button
                        key={dt}
                        type="button"
                        disabled={blockedByFreeHit}
                        onClick={() => handleSelectDismissal(dt)}
                        className={`min-h-[42px] px-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap ${
                          active
                            ? 'bg-[#184285] text-white border-[#184285] shadow-xs'
                            : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                        }`}
                      >
                        {dtMeta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
                  Non-Bowler & Other Dismissals
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {NON_BOWLER_DISMISSALS.map((dt) => {
                    const dtMeta = DISMISSAL_META[dt];
                    const active = wicketType === dt;
                    return (
                      <button
                        key={dt}
                        type="button"
                        onClick={() => handleSelectDismissal(dt)}
                        className={`min-h-[42px] px-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#184285] text-white border-[#184285] shadow-xs'
                            : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                        }`}
                      >
                        {dtMeta.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Dynamic Context Fields */}
          <section className="shrink-0 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
            <div className="px-4 py-2.5 bg-[#ECEFF3] flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Dismissal Context
              </span>
              <span className="text-[11px] font-semibold text-[#64748B]">
                {meta.label}
              </span>
            </div>

            {/* Delivery Context (Legal / Wide / No-Ball / Bye / Leg-Bye) */}
            {!isNonBallAdministrative && (
              <div className="px-4 py-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1E293B]">
                    Delivery Type
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {deliveryKind === 'none'
                      ? 'Legal delivery'
                      : deliveryKind === 'wide'
                        ? `Wide (+${wideBase} extra)`
                        : deliveryKind === 'noball'
                          ? `No-Ball (+${nbBase} extra · Free Hit next)`
                          : deliveryKind === 'bye'
                            ? 'Legal ball · Byes'
                            : 'Legal ball · Leg-Byes'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'none', label: 'Legal', disabled: false },
                      {
                        id: 'wide',
                        label: 'Wide',
                        disabled: !meta.allowedOnWide,
                      },
                      {
                        id: 'noball',
                        label: 'No-Ball',
                        disabled: !meta.allowedOnNoBall,
                      },
                      ...(supportsRunsAndExtras
                        ? [
                            { id: 'bye' as const, label: 'Bye', disabled: false },
                            {
                              id: 'legbye' as const,
                              label: 'Leg-Bye',
                              disabled: false,
                            },
                          ]
                        : []),
                    ] as { id: DeliveryContextKind; label: string; disabled: boolean }[]
                  ).map((opt) => {
                    const active = deliveryKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={opt.disabled}
                        onClick={() => handleSelectDeliveryKind(opt.id)}
                        className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap ${
                          active
                            ? 'bg-[#0095D9] text-white border-[#0095D9]'
                            : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Out Batter Selector */}
            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-semibold text-[#1E293B]">
                  Who Was Dismissed
                </div>
                <div className="text-[11px] text-[#64748B]">
                  {meta.canDismissNonStriker
                    ? 'Select Striker or Non-Striker'
                    : `${meta.label} applies to Striker only`}
                </div>
              </div>

              {meta.canDismissNonStriker ? (
                <div className="grid grid-cols-2 gap-1.5 sm:w-[270px]">
                  <button
                    type="button"
                    onClick={() => setDismissedEnd('striker')}
                    className={`min-h-[40px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer truncate ${
                      effectiveDismissedEnd === 'striker'
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                    }`}
                  >
                    * {strikerObj?.shortName ?? 'Striker'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedEnd('non_striker')}
                    className={`min-h-[40px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer truncate ${
                      effectiveDismissedEnd === 'non_striker'
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                    }`}
                  >
                    {nonStrikerObj?.shortName ?? 'Non-Striker'}
                  </button>
                </div>
              ) : (
                <div className="px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-bold text-[#184285] whitespace-nowrap">
                  * {strikerObj?.shortName ?? 'Striker'} (Striker)
                </div>
              )}
            </div>

            {/* Fielder / Wicketkeeper Row (ONLY for Caught, Run Out, Stumped) */}
            {showsFielderRow && (
              <div className="px-4 py-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <div className="text-xs font-semibold text-[#1E293B]">
                      {wicketType === 'stumped'
                        ? 'Wicketkeeper (Stumped)'
                        : wicketType === 'caught'
                          ? 'Fielder (Caught)'
                          : 'Fielder (Run Out)'}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {wicketType === 'stumped'
                        ? 'Defaults to designated WK; override or pick sub if needed'
                        : 'Select fielding XI member or Substitute Fielder'}
                    </div>
                  </div>

                  {wicketType === 'caught' && bowlerObj && (
                    <button
                      type="button"
                      onClick={() =>
                        setFielderId(isCaughtAndBowled ? '' : bowlerId)
                      }
                      className={`min-h-[36px] px-3 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        isCaughtAndBowled
                          ? 'bg-[#0095D9] text-white border-[#0095D9]'
                          : 'bg-[#F8FAFC] text-[#184285] border-[#0095D9]/50 hover:bg-[#0095D9]/10'
                      }`}
                    >
                      {isCaughtAndBowled && <Check className="w-3.5 h-3.5" />}
                      Caught & Bowled
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Fielder or Wicketkeeper"
                    value={fielderId}
                    onChange={(e) => setFielderId(e.target.value)}
                    className="h-11 w-full sm:flex-1 min-w-0 px-3 text-base sm:text-xs font-semibold text-[#1E293B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0095D9]"
                  >
                    {wicketType !== 'stumped' && (
                      <option value="">
                        {wicketType === 'run_out'
                          ? 'Unassisted / Team Run Out'
                          : 'Select Fielder'}
                      </option>
                    )}
                    {wicketType === 'stumped' && !defaultWicketkeeper && (
                      <option value="">Select Wicketkeeper</option>
                    )}
                    <option value="__sub__">Substitute Fielder (sub)</option>
                    {inn.bowlingTeam.players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortName}
                        {getPlayerRoleTags(inn.bowlingTeam, p.id)}
                        {p.id === bowlerId ? ' [Bowler]' : ''}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setFielderId(fielderId === '__sub__' ? '' : '__sub__')
                    }
                    className={`min-h-[44px] px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      fielderId === '__sub__'
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                    }`}
                  >
                    Sub Fielder
                  </button>
                </div>
              </div>
            )}

            {/* Completed Runs & No-Ball Extra Type (ONLY for Run Out & Obstructing Field) */}
            {supportsRunsAndExtras && (
              <div className="px-4 py-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#1E293B]">
                      Runs Completed on the Ball
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#64748B]">
                      {deliveryKind === 'none'
                        ? `${runsCompleted} off bat`
                        : deliveryKind === 'wide'
                          ? `${wideBase} Wd + ${runsCompleted} ran = ${totalBallRuns} total`
                          : deliveryKind === 'noball'
                            ? `${nbBase} NB + ${runsCompleted} ${nbExtraKind === 'none' ? 'off bat' : nbExtraKind === 'bye' ? 'byes' : 'leg-byes'} = ${totalBallRuns} total`
                            : `${Math.max(1, runsCompleted)} ${deliveryKind === 'bye' ? 'byes' : 'leg-byes'}`}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease completed runs"
                      disabled={runsCompleted <= minRuns}
                      onClick={() =>
                        setRunsCompleted((v) => Math.max(minRuns, v - 1))
                      }
                      className="w-10 h-10 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] disabled:opacity-35 flex items-center justify-center text-[#1E293B] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-9 text-center font-mono tabular-nums text-base font-bold text-[#184285]">
                      {runsCompleted}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase completed runs"
                      disabled={runsCompleted >= 6}
                      onClick={() => setRunsCompleted((v) => Math.min(6, v + 1))}
                      className="w-10 h-10 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] disabled:opacity-35 flex items-center justify-center text-[#1E293B] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Quick run presets + No-Ball extra breakdown */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {[0, 1, 2, 3].map((r) => {
                      const disabled = r < minRuns;
                      const active = runsCompleted === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          disabled={disabled}
                          onClick={() => setRunsCompleted(r)}
                          className={`min-h-[34px] min-w-[38px] px-2.5 text-xs font-mono tabular-nums font-bold rounded-lg border transition-colors cursor-pointer disabled:opacity-35 ${
                            active
                              ? 'bg-[#184285] text-white border-[#184285]'
                              : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                          }`}
                        >
                          {r}
                        </button>
                      );
                    })}
                  </div>

                  {deliveryKind === 'noball' && (
                    <div className="inline-flex rounded-lg bg-[#F1F5F9] p-0.5 border border-[#E2E8F0]">
                      {(
                        [
                          ['none', 'Bat'],
                          ['bye', 'Bye'],
                          ['legbye', 'Leg-Bye'],
                        ] as [NoballExtraKind, string][]
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setNbExtraKind(k)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                            nbExtraKind === k
                              ? 'bg-white text-[#184285] shadow-xs'
                              : 'text-[#64748B] hover:text-[#1E293B]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Batters Crossed Toggle (ONLY for Caught, Run Out, Obstructing Field) */}
            {meta.supportsCrossing && (
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#1E293B]">
                    Batters Crossed Before Dismissal
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {endVacatedPreview}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={crossingsCompleted}
                  aria-label="Batters Crossed Before Dismissal"
                  onClick={() => setCrossingsCompleted((v) => !v)}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    crossingsCompleted ? 'bg-[#0095D9]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      crossingsCompleted ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}
          </section>

          {/* Section 3: Incoming Batter OR All-Out End-Innings Confirmation */}
          {isAllOutWicket ? (
            <section className="shrink-0 rounded-xl border border-[#E14B5A]/40 bg-[#FEF2F2] px-4 py-3.5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#E14B5A] text-white flex items-center justify-center shrink-0">
                <Flag className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#991B1B]">
                  All Out — End Innings
                </div>
                <p className="text-xs text-[#7F1D1D] mt-0.5 leading-relaxed">
                  Wicket #{inn.wickets + 1} of {inn.maxWickets} completes the{' '}
                  <strong>{inn.battingTeam.name}</strong> innings. Tap{' '}
                  <strong>Done</strong> to record the final wicket and close the
                  innings automatically.
                </p>
              </div>
            </section>
          ) : (
            <section className="shrink-0 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Incoming Batter
                </span>
                <button
                  type="button"
                  onClick={() => setShowQuickAdd((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#184285] hover:text-[#0095D9] cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showQuickAdd ? 'Close Quick-Add' : '+ Quick-Add Player'}
                </button>
              </div>

              <div className="p-3.5 flex flex-col gap-3">
                <select
                  aria-label="Incoming Batter"
                  value={incomingBatterId}
                  onChange={(e) => setIncomingBatterId(e.target.value)}
                  className="h-11 w-full px-3 text-base sm:text-xs font-semibold text-[#1E293B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0095D9]"
                >
                  <option value="">
                    Auto (Next in Batting Order
                    {eligibleIncoming[0]
                      ? ` · ${eligibleIncoming[0].player.shortName}`
                      : ''}
                    )
                  </option>
                  {eligibleIncoming.map(({ player, isRetiredHurtReturn }) => (
                    <option key={player.id} value={player.id}>
                      {player.name}
                      {getPlayerRoleTags(inn.battingTeam, player.id)}
                      {isRetiredHurtReturn ? ' (Retd Hurt — Eligible to Return)' : ''}
                    </option>
                  ))}
                </select>

                {eligibleIncoming.length === 0 && !showQuickAdd && (
                  <p className="text-[11px] text-[#B45309] bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    No unbatted squad players remaining. Use{' '}
                    <strong>+ Quick-Add Player</strong> above if adding a new batter.
                  </p>
                )}

                {showQuickAdd && (
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex flex-col gap-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#184285]">
                      Add Batter to {inn.battingTeam.shortCode} Squad
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Full player name"
                        value={quickAddName}
                        onChange={(e) => setQuickAddName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleQuickAddSubmit();
                          }
                        }}
                        className="h-10 w-full sm:flex-1 min-w-0 px-3 text-base sm:text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                      />
                      <select
                        aria-label="New Player Role"
                        value={quickAddRole}
                        onChange={(e) =>
                          setQuickAddRole(e.target.value as Player['role'])
                        }
                        className="h-10 px-2.5 text-base sm:text-xs font-semibold bg-white border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                      >
                        <option value="batter">Batter</option>
                        <option value="all_rounder">All-Rounder</option>
                        <option value="bowler">Bowler</option>
                        <option value="keeper">Wicketkeeper</option>
                      </select>
                      <button
                        type="button"
                        disabled={!quickAddName.trim()}
                        onClick={handleQuickAddSubmit}
                        className="min-h-[40px] px-3.5 text-xs font-bold bg-[#184285] text-white rounded-lg hover:bg-[#256BB2] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        Add & Select
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Validation Errors / Warnings */}
          {!validation.valid && (
            <div className="shrink-0 px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2 text-xs text-[#991B1B]">
              <AlertTriangle className="w-4 h-4 text-[#E14B5A] shrink-0 mt-0.5" />
              <span>{validation.errors[0]}</span>
            </div>
          )}
          {validation.valid && validation.warnings.length > 0 && (
            <div className="shrink-0 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-[11px] text-amber-900">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>{validation.warnings[0]}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
