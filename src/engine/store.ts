import { idbWrite, safeLocalStorageWrite } from '../services/offlineStorage';
import { computeMatchState, isLegalDeliveryForEvent, reindexInningsEvents } from './cricketEngine';
import { DISMISSAL_META } from './formats';
import { createDefaultConfig } from './seed';
import {
  CatchRuleVersion,
  ComputedMatchState,
  DeliveryEvent,
  DismissalType,
  DLSOverride,
  ExtraType,
  InningsEndOverride,
  MatchConfig,
  NoballExtraKind,
  Player,
  ShotBoundaryType,
  ShotDistance,
  ShotZone,
} from './types';

export interface MatchSnapshot {
  config: MatchConfig;
  events: DeliveryEvent[];
  activeInningsOverride: number | null;
  pendingStrikerId: string | null;
  pendingNonStrikerId: string | null;
  pendingBowlerId: string | null;
}

export interface MatchHistoryState {
  past: MatchSnapshot[];
  present: MatchSnapshot;
  future: MatchSnapshot[];
  lastActionLabel: string;
}

export interface RecordDeliveryPayload {
  innings?: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsOffBat: number;
  extraType: ExtraType;
  extraRuns: number;
  noballExtraKind?: NoballExtraKind;
  wicketType: DismissalType;
  dismissedPlayerId?: string | null;
  fielderId?: string | null;
  shotZone?: ShotZone | null;
  shotDistance?: ShotDistance | null;
  boundaryType?: ShotBoundaryType | null;
  crossingsCompleted?: boolean;
  incomingBatterId?: string | null;
  nextBowlerId?: string | null;
  penaltyReason?: string;
  isAllRun?: boolean;
}

export type MatchAction =
  | { type: 'RECORD_DELIVERY'; payload: RecordDeliveryPayload }
  | { type: 'UNDO' }
  | { type: 'UNDO_COUNT'; count: number }
  | { type: 'REDO' }
  | { type: 'JUMP_TO_EVENT_COUNT'; count: number }
  | {
      type: 'EDIT_EVENT';
      eventId: string;
      patch: Partial<DeliveryEvent>;
      moveToInningsIndex?: number;
      recomputeDownstreamStrike?: boolean;
    }
  | {
      type: 'INSERT_EVENT';
      innings: number;
      insertAtInningsIndex: number;
      payload: Omit<RecordDeliveryPayload, 'innings'>;
      recomputeDownstreamStrike?: boolean;
    }
  | { type: 'DELETE_EVENT'; eventId: string; recomputeDownstreamStrike?: boolean }
  | { type: 'START_NEXT_INNINGS'; inningsNumber: number }
  | { type: 'SET_ACTIVE_INNINGS'; inningsNumber: number }
  | {
      type: 'END_INNINGS_EARLY';
      inningsNumber: number;
      reason?: InningsEndOverride['reason'];
      note?: string;
    }
  | { type: 'RESOLVE_TIE_SPLIT_POINTS' }
  | {
      type: 'FINISH_MATCH';
      outcome: 'winner' | 'no_result' | 'tied';
      winnerTeamId?: string | null;
      reasonText?: string;
    }
  | { type: 'START_SUPER_OVER' }
  | { type: 'SWAP_STRIKE' }
  | { type: 'SELECT_BOWLER'; bowlerId: string }
  | { type: 'SELECT_BATTERS'; strikerId: string; nonStrikerId: string }
  | { type: 'SET_DLS_OVERRIDE'; dlsOverride: DLSOverride }
  | { type: 'SET_CATCH_RULE'; catchRuleVersion: CatchRuleVersion }
  | { type: 'UPDATE_CONFIG'; config: MatchConfig }
  | {
      type: 'UPDATE_TEAM_LINEUP';
      teamId: string;
      players: Player[];
      substitutes?: Player[];
      captainId?: string;
      wicketkeeperId?: string;
    }
  | {
      type: 'LOAD_SCENARIO';
      config: MatchConfig;
      events: DeliveryEvent[];
      label?: string;
      strikerId?: string | null;
      nonStrikerId?: string | null;
      bowlerId?: string | null;
    }
  | {
      type: 'START_CUSTOM_MATCH';
      config: MatchConfig;
      strikerId: string;
      nonStrikerId: string;
      bowlerId: string;
    }
  | {
      type: 'ACTIVATE_SUBSTITUTE';
      teamId: string;
      substituteId: string;
      replacedPlayerId?: string;
    }
  | {
      type: 'ADD_SQUAD_PLAYER';
      teamId: string;
      player: Player;
    }
  | { type: 'COMPLETE_OVER'; bowlerId: string }
  | { type: 'RESET_MATCH' }
  | { type: 'DISCARD_MATCH'; matchId?: string }
  | { type: 'RESTORE_HISTORY_STATE'; state: MatchHistoryState };

const STORAGE_KEY = 'overlog_match_state_v2';

function pushPast(state: MatchHistoryState, nextPresent: MatchSnapshot, label: string): MatchHistoryState {
  return {
    past: [...state.past, state.present],
    present: nextPresent,
    future: [],
    lastActionLabel: label,
  };
}

export function createInitialHistoryState(): MatchHistoryState {
  const initialConfig = createDefaultConfig({ matchId: 'match_initial' });
  return {
    past: [],
    present: {
      config: initialConfig,
      events: [],
      activeInningsOverride: null,
      pendingStrikerId: null,
      pendingNonStrikerId: null,
      pendingBowlerId: null,
    },
    future: [],
    lastActionLabel: 'Ready to score',
  };
}

export function loadPersistedHistoryState(): MatchHistoryState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialHistoryState();
    const parsed = JSON.parse(raw) as MatchHistoryState;
    if (
      parsed &&
      parsed.present &&
      parsed.present.config &&
      Array.isArray(parsed.present.events)
    ) {
      return {
        past: Array.isArray(parsed.past) ? parsed.past : [],
        present: parsed.present,
        future: Array.isArray(parsed.future) ? parsed.future : [],
        lastActionLabel: parsed.lastActionLabel ?? 'Restored from local storage',
      };
    }
  } catch {
    // Fallback to default seed on corrupted storage
  }
  return createInitialHistoryState();
}

export function persistHistoryState(state: MatchHistoryState): void {
  safeLocalStorageWrite(STORAGE_KEY, 'match_history', state);
  void idbWrite('match_history', state);
}

export function getComputedFromSnapshot(snapshot: MatchSnapshot): ComputedMatchState {
  return computeMatchState(
    snapshot.config,
    snapshot.events,
    snapshot.activeInningsOverride ?? undefined
  );
}

let eventCounter = 1;
function makeEventId(matchId: string, length: number): string {
  eventCounter += 1;
  return `evt_${matchId}_${String(length + 1).padStart(4, '0')}_${eventCounter.toString(36)}`;
}

/**
 * Replays events within `targetInnings` from `startAtInningsEventIndex` (0-indexed within innings)
 * onward to propagate accurate striker/non-striker & dismissal alignment after an edit, insert,
 * position move, or deletion.
 */
function recomputeInningsStrikeChain(
  config: MatchConfig,
  reindexedEvents: DeliveryEvent[],
  targetInnings: number,
  startAtInningsEventIndex: number,
  keepAnchorStrikerAtStart = true
): DeliveryEvent[] {
  const result: DeliveryEvent[] = [];
  const prefixAll: DeliveryEvent[] = [];
  let innSeen = 0;

  for (let i = 0; i < reindexedEvents.length; i++) {
    const ev = reindexedEvents[i];
    if (ev.innings !== targetInnings) {
      result.push(ev);
      if (ev.innings < targetInnings) {
        prefixAll.push(ev);
      }
      continue;
    }

    const beforeAnchor = innSeen < startAtInningsEventIndex;
    const isAnchorKept = keepAnchorStrikerAtStart && innSeen === startAtInningsEventIndex;

    if (beforeAnchor || isAnchorKept) {
      let adjusted = ev;
      if (isAnchorKept) {
        const prevState = computeMatchState(config, prefixAll, targetInnings);
        const prevInn = prevState.inningsMap[targetInnings];
        const prevStriker = prevInn?.strikerId ?? ev.strikerId;
        const prevNonStriker = prevInn?.nonStrikerId ?? ev.nonStrikerId;
        let nextNonStriker = ev.nonStrikerId;
        if (ev.strikerId === nextNonStriker) {
          nextNonStriker =
            prevStriker && prevStriker !== ev.strikerId
              ? prevStriker
              : prevNonStriker && prevNonStriker !== ev.strikerId
                ? prevNonStriker
                : ev.nonStrikerId;
        }
        if (nextNonStriker !== ev.nonStrikerId) {
          adjusted = Object.freeze({ ...ev, nonStrikerId: nextNonStriker });
        }
      }
      result.push(adjusted);
      prefixAll.push(adjusted);
      innSeen += 1;
      continue;
    }

    const prevState = computeMatchState(config, prefixAll, targetInnings);
    const inn = prevState.inningsMap[targetInnings];
    const nextStrikerId = inn?.strikerId ?? ev.strikerId;
    const nextNonStrikerId = inn?.nonStrikerId ?? ev.nonStrikerId;

    let nextDismissed = ev.dismissedPlayerId;
    if (ev.wicketType !== 'none') {
      const meta = DISMISSAL_META[ev.wicketType];
      if (!meta.canDismissNonStriker) {
        nextDismissed = nextStrikerId;
      } else if (ev.dismissedPlayerId === ev.strikerId) {
        nextDismissed = nextStrikerId;
      } else if (ev.dismissedPlayerId === ev.nonStrikerId) {
        nextDismissed = nextNonStrikerId;
      }
    }

    const nextIncoming =
      ev.incomingBatterId && ev.incomingBatterId === nextDismissed
        ? undefined
        : ev.incomingBatterId;

    const updated =
      nextStrikerId === ev.strikerId &&
      nextNonStrikerId === ev.nonStrikerId &&
      nextDismissed === ev.dismissedPlayerId &&
      nextIncoming === ev.incomingBatterId
        ? ev
        : Object.freeze({
            ...ev,
            strikerId: nextStrikerId,
            nonStrikerId: nextNonStrikerId,
            dismissedPlayerId: nextDismissed,
            incomingBatterId: nextIncoming,
          });

    result.push(updated);
    prefixAll.push(updated);
    innSeen += 1;
  }

  return result;
}

function getInningsEventIndices(events: DeliveryEvent[], innings: number): number[] {
  const indices: number[] = [];
  events.forEach((ev, idx) => {
    if (ev.innings === innings) indices.push(idx);
  });
  return indices;
}

function insertEventIntoInnings(
  events: DeliveryEvent[],
  innings: number,
  insertAtInningsIndex: number,
  newEvent: DeliveryEvent
): { events: DeliveryEvent[]; clampedInningsIndex: number } {
  const innIndices = getInningsEventIndices(events, innings);
  const clamped = Math.max(0, Math.min(insertAtInningsIndex, innIndices.length));
  const nextEvents = [...events];
  if (innIndices.length === 0) {
    const firstLaterIdx = nextEvents.findIndex((e) => e.innings > innings);
    if (firstLaterIdx === -1) {
      nextEvents.push(newEvent);
    } else {
      nextEvents.splice(firstLaterIdx, 0, newEvent);
    }
  } else if (clamped >= innIndices.length) {
    const afterLast = innIndices[innIndices.length - 1] + 1;
    nextEvents.splice(afterLast, 0, newEvent);
  } else {
    nextEvents.splice(innIndices[clamped], 0, newEvent);
  }
  return { events: nextEvents, clampedInningsIndex: clamped };
}

export function matchReducer(
  state: MatchHistoryState,
  action: MatchAction
): MatchHistoryState {
  switch (action.type) {
    case 'RECORD_DELIVERY': {
      const { present } = state;
      const computed = getComputedFromSnapshot(present);
      const targetInnings = action.payload.innings ?? computed.activeInningsNumber;
      const innState = computed.inningsMap[targetInnings] ?? computed.activeInnings;
      const p = action.payload;
      const isLegal = isLegalDeliveryForEvent(p.extraType, p.wicketType, present.config.rules);

      const newEvent: DeliveryEvent = Object.freeze({
        eventId: makeEventId(present.config.matchId, present.events.length),
        matchId: present.config.matchId,
        innings: targetInnings,
        over: innState.nextOver,
        ballInOver: innState.nextBallInOver,
        strikerId: p.strikerId,
        nonStrikerId: p.nonStrikerId,
        bowlerId: p.bowlerId,
        runsOffBat: p.runsOffBat,
        extraType: p.extraType,
        extraRuns: p.extraRuns,
        isLegalDelivery: isLegal,
        wicketType: p.wicketType,
        dismissedPlayerId:
          p.wicketType !== 'none' ? p.dismissedPlayerId ?? p.strikerId : null,
        fielderId: p.wicketType !== 'none' ? p.fielderId ?? null : null,
        shotZone: p.shotZone ?? null,
        shotDistance: p.shotZone ? p.shotDistance ?? undefined : undefined,
        boundaryType: p.shotZone ? p.boundaryType ?? undefined : undefined,
        timestamp: new Date().toISOString(),
        noballExtraKind: p.extraType === 'noball' ? p.noballExtraKind ?? 'none' : undefined,
        crossingsCompleted: p.crossingsCompleted,
        incomingBatterId: p.incomingBatterId ?? undefined,
        nextBowlerId: p.nextBowlerId ?? undefined,
        penaltyReason: p.penaltyReason,
        isAllRun: p.isAllRun,
      });

      const nextPresent: MatchSnapshot = {
        ...present,
        events: [...present.events, newEvent],
        activeInningsOverride: targetInnings,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      };
      return pushPast(state, nextPresent, `Ball ${newEvent.over}.${newEvent.ballInOver} recorded`);
    }

    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      return {
        past: nextPast,
        present: previous,
        future: [state.present, ...state.future],
        lastActionLabel: 'Undid last action',
      };
    }

    case 'UNDO_COUNT': {
      const steps = Math.min(Math.max(0, action.count), state.past.length);
      if (steps === 0) return state;
      let nextPast = state.past;
      let nextPresent = state.present;
      const popped: MatchSnapshot[] = [];
      for (let i = 0; i < steps; i++) {
        popped.unshift(nextPresent);
        nextPresent = nextPast[nextPast.length - 1];
        nextPast = nextPast.slice(0, -1);
      }
      return {
        past: nextPast,
        present: nextPresent,
        future: [...popped, ...state.future],
        lastActionLabel: `Undid ${steps} step${steps === 1 ? '' : 's'}`,
      };
    }

    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const nextFuture = state.future.slice(1);
      return {
        past: [...state.past, state.present],
        present: next,
        future: nextFuture,
        lastActionLabel: 'Redid action',
      };
    }

    case 'JUMP_TO_EVENT_COUNT': {
      const targetLen = Math.max(0, Math.min(action.count, state.present.events.length));
      if (targetLen === state.present.events.length) return state;
      const truncated = state.present.events.slice(0, targetLen);
      const nextPresent: MatchSnapshot = {
        ...state.present,
        events: truncated,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      };
      return pushPast(state, nextPresent, `Rewound event log to ${targetLen} balls`);
    }

    case 'EDIT_EVENT': {
      const idx = state.present.events.findIndex((e) => e.eventId === action.eventId);
      if (idx === -1) return state;
      const existing = state.present.events[idx];
      const innIndicesBefore = getInningsEventIndices(state.present.events, existing.innings);
      const currentInningsIdx = innIndicesBefore.indexOf(idx);

      const mergedExtraType = action.patch.extraType ?? existing.extraType;
      const mergedWicketType = action.patch.wicketType ?? existing.wicketType;
      const mergedStrikerId = action.patch.strikerId ?? existing.strikerId;
      let mergedNonStrikerId = action.patch.nonStrikerId ?? existing.nonStrikerId;
      if (
        action.patch.strikerId &&
        action.patch.nonStrikerId === undefined &&
        mergedStrikerId === existing.nonStrikerId
      ) {
        mergedNonStrikerId = existing.strikerId;
      }

      const updatedEvent: DeliveryEvent = Object.freeze({
        ...existing,
        ...action.patch,
        strikerId: mergedStrikerId,
        nonStrikerId: mergedNonStrikerId,
        isLegalDelivery: isLegalDeliveryForEvent(
          mergedExtraType,
          mergedWicketType,
          state.present.config.rules
        ),
        dismissedPlayerId:
          mergedWicketType === 'none'
            ? null
            : action.patch.dismissedPlayerId !== undefined
              ? action.patch.dismissedPlayerId
              : existing.dismissedPlayerId ?? mergedStrikerId,
        fielderId:
          mergedWicketType === 'none'
            ? null
            : action.patch.fielderId !== undefined
              ? action.patch.fielderId
              : existing.fielderId,
        incomingBatterId:
          mergedWicketType === 'none'
            ? undefined
            : action.patch.incomingBatterId !== undefined
              ? action.patch.incomingBatterId
              : existing.incomingBatterId,
        crossingsCompleted:
          mergedWicketType === 'none'
            ? undefined
            : action.patch.crossingsCompleted ?? existing.crossingsCompleted,
        isAllRun:
          mergedExtraType === 'none'
            ? action.patch.isAllRun !== undefined
              ? action.patch.isAllRun
              : existing.isAllRun
            : undefined,
        shotZone:
          action.patch.shotZone !== undefined
            ? action.patch.shotZone
            : existing.shotZone,
        shotDistance:
          action.patch.shotZone === null
            ? undefined
            : action.patch.shotDistance !== undefined
              ? action.patch.shotDistance
              : existing.shotDistance,
        boundaryType:
          action.patch.shotZone === null
            ? undefined
            : action.patch.boundaryType !== undefined
              ? action.patch.boundaryType
              : existing.boundaryType,
        noballExtraKind:
          mergedExtraType === 'noball'
            ? action.patch.noballExtraKind ?? existing.noballExtraKind ?? 'none'
            : undefined,
      });

      const shouldMove =
        action.moveToInningsIndex !== undefined &&
        action.moveToInningsIndex !== currentInningsIdx;

      let nextEvents: DeliveryEvent[];
      let replayStartInningsIdx = currentInningsIdx;
      let keepAnchorAtStart = true;

      if (shouldMove) {
        const withoutExisting = state.present.events.filter(
          (e) => e.eventId !== action.eventId
        );
        const inserted = insertEventIntoInnings(
          withoutExisting,
          existing.innings,
          action.moveToInningsIndex!,
          updatedEvent
        );
        nextEvents = inserted.events;
        replayStartInningsIdx = Math.min(currentInningsIdx, inserted.clampedInningsIndex);
        keepAnchorAtStart = false;
      } else {
        nextEvents = [...state.present.events];
        nextEvents[idx] = updatedEvent;
      }

      let reindexed = reindexInningsEvents(nextEvents, state.present.config.rules);
      if (action.recomputeDownstreamStrike || shouldMove) {
        reindexed = recomputeInningsStrikeChain(
          state.present.config,
          reindexed,
          updatedEvent.innings,
          replayStartInningsIdx,
          keepAnchorAtStart
        );
      }

      const finalEdited =
        reindexed.find((e) => e.eventId === updatedEvent.eventId) ?? updatedEvent;
      const nextPresent: MatchSnapshot = {
        ...state.present,
        events: reindexed,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      };
      return pushPast(
        state,
        nextPresent,
        `Edited ball ${finalEdited.over}.${finalEdited.ballInOver}`
      );
    }

    case 'INSERT_EVENT': {
      const { present } = state;
      const p = action.payload;
      const isLegal = isLegalDeliveryForEvent(p.extraType, p.wicketType, present.config.rules);
      const newEvent: DeliveryEvent = Object.freeze({
        eventId: makeEventId(present.config.matchId, present.events.length),
        matchId: present.config.matchId,
        innings: action.innings,
        over: 0,
        ballInOver: 1,
        strikerId: p.strikerId,
        nonStrikerId: p.nonStrikerId,
        bowlerId: p.bowlerId,
        runsOffBat: p.runsOffBat,
        extraType: p.extraType,
        extraRuns: p.extraRuns,
        isLegalDelivery: isLegal,
        wicketType: p.wicketType,
        dismissedPlayerId:
          p.wicketType !== 'none' ? p.dismissedPlayerId ?? p.strikerId : null,
        fielderId: p.wicketType !== 'none' ? p.fielderId ?? null : null,
        shotZone: p.shotZone ?? null,
        shotDistance: p.shotZone ? p.shotDistance ?? undefined : undefined,
        boundaryType: p.shotZone ? p.boundaryType ?? undefined : undefined,
        timestamp: new Date().toISOString(),
        noballExtraKind: p.extraType === 'noball' ? p.noballExtraKind ?? 'none' : undefined,
        crossingsCompleted: p.crossingsCompleted,
        incomingBatterId: p.incomingBatterId ?? undefined,
        nextBowlerId: p.nextBowlerId ?? undefined,
        penaltyReason: p.penaltyReason,
        isAllRun: p.isAllRun,
      });

      const inserted = insertEventIntoInnings(
        present.events,
        action.innings,
        action.insertAtInningsIndex,
        newEvent
      );
      let reindexed = reindexInningsEvents(inserted.events, present.config.rules);
      if (action.recomputeDownstreamStrike ?? true) {
        reindexed = recomputeInningsStrikeChain(
          present.config,
          reindexed,
          action.innings,
          inserted.clampedInningsIndex,
          true
        );
      }
      const finalInserted =
        reindexed.find((e) => e.eventId === newEvent.eventId) ?? newEvent;
      const nextPresent: MatchSnapshot = {
        ...present,
        events: reindexed,
        activeInningsOverride: action.innings,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      };
      return pushPast(
        state,
        nextPresent,
        `Inserted ball at ${finalInserted.over}.${finalInserted.ballInOver}`
      );
    }

    case 'DELETE_EVENT': {
      const delIdx = state.present.events.findIndex((e) => e.eventId === action.eventId);
      if (delIdx === -1) return state;
      const targetInnings = state.present.events[delIdx].innings;
      const innIndicesBefore = getInningsEventIndices(state.present.events, targetInnings);
      const delInningsIdx = innIndicesBefore.indexOf(delIdx);
      const filtered = state.present.events.filter((e) => e.eventId !== action.eventId);
      let reindexed = reindexInningsEvents(filtered, state.present.config.rules);
      if (action.recomputeDownstreamStrike ?? true) {
        reindexed = recomputeInningsStrikeChain(
          state.present.config,
          reindexed,
          targetInnings,
          Math.max(0, delInningsIdx),
          false
        );
      }
      const nextPresent: MatchSnapshot = {
        ...state.present,
        events: reindexed,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      };
      return pushPast(state, nextPresent, 'Deleted delivery & re-indexed timeline');
    }

    case 'START_NEXT_INNINGS': {
      const nextPresent: MatchSnapshot = {
        ...state.present,
        activeInningsOverride: action.inningsNumber,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      };
      return pushPast(state, nextPresent, `Started innings ${action.inningsNumber}`);
    }

    case 'SET_ACTIVE_INNINGS': {
      return {
        ...state,
        present: {
          ...state.present,
          activeInningsOverride: action.inningsNumber,
          pendingStrikerId: null,
          pendingNonStrikerId: null,
          pendingBowlerId: null,
        },
        lastActionLabel: `Viewing innings ${action.inningsNumber}`,
      };
    }

    case 'END_INNINGS_EARLY': {
      const reason = action.reason ?? 'declared';
      const nextConfig: MatchConfig = {
        ...state.present.config,
        endedInnings: {
          ...(state.present.config.endedInnings ?? {}),
          [action.inningsNumber]: { reason, note: action.note },
        },
      };
      return pushPast(
        state,
        {
          ...state.present,
          config: nextConfig,
          pendingStrikerId: null,
          pendingNonStrikerId: null,
          pendingBowlerId: null,
        },
        `Closed Innings ${action.inningsNumber} (${reason})`
      );
    }

    case 'RESOLVE_TIE_SPLIT_POINTS': {
      const nextConfig: MatchConfig = {
        ...state.present.config,
        tieResolution: 'split_points',
      };
      return pushPast(
        state,
        {
          ...state.present,
          config: nextConfig,
        },
        'Finalized tied match (split points)'
      );
    }

    case 'FINISH_MATCH': {
      const nextConfig: MatchConfig = {
        ...state.present.config,
        tieResolution: action.outcome === 'tied' ? state.present.config.tieResolution : undefined,
        matchEndOverride: {
          status: action.outcome === 'winner' ? 'completed' : action.outcome,
          winnerTeamId: action.winnerTeamId ?? null,
          reasonText: action.reasonText,
        },
      };
      return pushPast(
        state,
        {
          ...state.present,
          config: nextConfig,
          pendingStrikerId: null,
          pendingNonStrikerId: null,
          pendingBowlerId: null,
        },
        action.outcome === 'no_result'
          ? 'Match finalized as No Result'
          : 'Match finalized'
      );
    }

    case 'START_SUPER_OVER': {
      const computed = getComputedFromSnapshot(state.present);
      const maxInn = Math.max(...computed.inningsOrder, 2);
      const nextInn = maxInn % 2 === 0 ? maxInn + 1 : maxInn + 2;
      const nextConfig: MatchConfig = {
        ...state.present.config,
        tieResolution: 'super_over',
        matchEndOverride: undefined,
      };
      const nextPresent: MatchSnapshot = {
        ...state.present,
        config: nextConfig,
        activeInningsOverride: nextInn,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      };
      return pushPast(state, nextPresent, `Started Super Over (Innings ${nextInn})`);
    }

    case 'SWAP_STRIKE': {
      const computed = getComputedFromSnapshot(state.present);
      const curStriker = state.present.pendingStrikerId ?? computed.activeInnings.strikerId;
      const curNonStriker = state.present.pendingNonStrikerId ?? computed.activeInnings.nonStrikerId;
      if (!curStriker || !curNonStriker) return state;
      return {
        ...state,
        present: {
          ...state.present,
          pendingStrikerId: curNonStriker,
          pendingNonStrikerId: curStriker,
        },
        lastActionLabel: 'Swapped striker and non-striker',
      };
    }

    case 'SELECT_BOWLER': {
      return {
        ...state,
        present: {
          ...state.present,
          pendingBowlerId: action.bowlerId,
        },
        lastActionLabel: 'Updated active bowler',
      };
    }

    case 'SELECT_BATTERS': {
      return {
        ...state,
        present: {
          ...state.present,
          pendingStrikerId: action.strikerId,
          pendingNonStrikerId: action.nonStrikerId,
        },
        lastActionLabel: 'Updated batters at crease',
      };
    }

    case 'SET_DLS_OVERRIDE': {
      const nextConfig: MatchConfig = {
        ...state.present.config,
        dlsOverride: { ...action.dlsOverride },
      };
      return pushPast(
        state,
        { ...state.present, config: nextConfig },
        action.dlsOverride.enabled
          ? `DLS override set (${action.dlsOverride.revisedTarget} in ${action.dlsOverride.revisedOvers} ov)`
          : 'DLS override cleared'
      );
    }

    case 'SET_CATCH_RULE': {
      const nextConfig: MatchConfig = {
        ...state.present.config,
        catchRuleVersion: action.catchRuleVersion,
      };
      return pushPast(
        state,
        { ...state.present, config: nextConfig },
        `Catch rule: ${action.catchRuleVersion === 'modern_2022' ? 'MCC 2022+' : 'Legacy Pre-2022'}`
      );
    }

    case 'UPDATE_CONFIG': {
      const reindexed = reindexInningsEvents(state.present.events, action.config.rules);
      return pushPast(
        state,
        {
          ...state.present,
          config: action.config,
          events: reindexed,
          pendingStrikerId: null,
          pendingNonStrikerId: null,
          pendingBowlerId: null,
        },
        `Updated match settings (${action.config.format})`
      );
    }

    case 'UPDATE_TEAM_LINEUP': {
      const patchTeam = (team: MatchConfig['teamA']) => {
        if (team.id !== action.teamId) return team;
        const capId = action.captainId ?? team.captainId;
        const wkId = action.wicketkeeperId ?? team.wicketkeeperId;
        const normalizedPlayers = action.players.map((p) => ({
          ...p,
          isCaptain: p.id === capId,
          isWicketkeeper: p.id === wkId,
          isSubstitute: false,
        }));
        const normalizedSubs = (action.substitutes ?? team.substitutes ?? []).map((p) => ({
          ...p,
          isSubstitute: true,
        }));
        return {
          ...team,
          players: normalizedPlayers,
          substitutes: normalizedSubs,
          captainId: capId,
          wicketkeeperId: wkId,
        };
      };
      const nextConfig: MatchConfig = {
        ...state.present.config,
        teamA: patchTeam(state.present.config.teamA),
        teamB: patchTeam(state.present.config.teamB),
      };
      return pushPast(
        state,
        {
          ...state.present,
          config: nextConfig,
        },
        'Updated team lineup & roles'
      );
    }

    case 'LOAD_SCENARIO': {
      return {
        past: [],
        present: {
          config: action.config,
          events: action.events,
          activeInningsOverride: null,
          pendingStrikerId: action.strikerId ?? null,
          pendingNonStrikerId: action.nonStrikerId ?? null,
          pendingBowlerId: action.bowlerId ?? null,
        },
        future: [],
        lastActionLabel: action.label ?? `Loaded ${action.config.title}`,
      };
    }

    case 'START_CUSTOM_MATCH': {
      return pushPast(
        state,
        {
          config: action.config,
          events: [],
          activeInningsOverride: 1,
          pendingStrikerId: action.strikerId,
          pendingNonStrikerId: action.nonStrikerId,
          pendingBowlerId: action.bowlerId,
        },
        `Started ${action.config.title} (${action.config.format})`
      );
    }

    case 'ACTIVATE_SUBSTITUTE': {
      const applySub = (team: MatchConfig['teamA']) => {
        if (team.id !== action.teamId) return team;
        const subs = team.substitutes ?? [];
        const chosen = subs.find((s) => s.id === action.substituteId);
        if (!chosen) return team;
        const activated = { ...chosen, isSubstitute: false };
        const remainingSubs = subs.filter((s) => s.id !== action.substituteId);
        return {
          ...team,
          players: [...team.players, activated],
          substitutes: remainingSubs,
        };
      };
      const nextConfig: MatchConfig = {
        ...state.present.config,
        teamA: applySub(state.present.config.teamA),
        teamB: applySub(state.present.config.teamB),
      };
      return pushPast(
        state,
        {
          ...state.present,
          config: nextConfig,
        },
        'Activated impact / substitute player'
      );
    }

    case 'ADD_SQUAD_PLAYER': {
      const appendPlayer = (team: MatchConfig['teamA']) => {
        if (team.id !== action.teamId) return team;
        if (team.players.some((p) => p.id === action.player.id)) return team;
        const normalized: Player = {
          ...action.player,
          isSubstitute: false,
        };
        return {
          ...team,
          players: [...team.players, normalized],
        };
      };
      const nextConfig: MatchConfig = {
        ...state.present.config,
        teamA: appendPlayer(state.present.config.teamA),
        teamB: appendPlayer(state.present.config.teamB),
      };
      return pushPast(
        state,
        {
          ...state.present,
          config: nextConfig,
        },
        `Added player ${action.player.shortName}`
      );
    }

    case 'COMPLETE_OVER': {
      const sampleRuns = [0, 1, 0, 2, 0, 4];
      let nextEvents = [...state.present.events];
      const baseComputed = getComputedFromSnapshot(state.present);
      const innNum = baseComputed.activeInningsNumber;
      const startLegal = baseComputed.activeInnings.legalBalls;
      const ballsLeft = 6 - (startLegal % 6);
      for (let i = 0; i < ballsLeft; i++) {
        const curState = computeMatchState(state.present.config, nextEvents, innNum);
        const curInn = curState.inningsMap[innNum];
        if (!curInn || curInn.isComplete) break;
        const ev: DeliveryEvent = Object.freeze({
          eventId: makeEventId(state.present.config.matchId, nextEvents.length),
          matchId: state.present.config.matchId,
          innings: innNum,
          over: curInn.nextOver,
          ballInOver: curInn.nextBallInOver,
          strikerId: curInn.strikerId ?? curInn.battingTeam.players[0].id,
          nonStrikerId: curInn.nonStrikerId ?? curInn.battingTeam.players[1].id,
          bowlerId: action.bowlerId || curInn.currentBowlerId || curInn.bowlingTeam.players[10].id,
          runsOffBat: sampleRuns[i % sampleRuns.length],
          extraType: 'none',
          extraRuns: 0,
          isLegalDelivery: true,
          wicketType: 'none',
          dismissedPlayerId: null,
          fielderId: null,
          shotZone: null,
          timestamp: new Date().toISOString(),
        });
        nextEvents = [...nextEvents, ev];
      }
      if (nextEvents.length === state.present.events.length) return state;
      return pushPast(
        state,
        {
          ...state.present,
          events: nextEvents,
          pendingStrikerId: null,
          pendingNonStrikerId: null,
          pendingBowlerId: null,
        },
        `Completed over (${nextEvents.length - state.present.events.length} legal balls)`
      );
    }

    case 'RESET_MATCH': {
      const freshConfig = createDefaultConfig({
        ...state.present.config,
        matchId: `match_${Date.now().toString(36)}`,
        endedInnings: undefined,
        tieResolution: undefined,
        matchEndOverride: undefined,
      });
      return pushPast(
        state,
        {
          config: freshConfig,
          events: [],
          activeInningsOverride: 1,
          pendingStrikerId: null,
          pendingNonStrikerId: null,
          pendingBowlerId: null,
        },
        'Reset match event log'
      );
    }

    case 'DISCARD_MATCH': {
      if (action.matchId && state.present.config.matchId !== action.matchId) {
        return state;
      }
      const fresh = createInitialHistoryState();
      return {
        ...fresh,
        lastActionLabel: 'Match deleted',
      };
    }

    case 'RESTORE_HISTORY_STATE': {
      return action.state;
    }

    default:
      return state;
  }
}
