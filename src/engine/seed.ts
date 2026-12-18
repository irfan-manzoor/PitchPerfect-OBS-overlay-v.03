import { idbWrite, safeLocalStorageWrite } from '../services/offlineStorage';
import { computeMatchState, isLegalDeliveryForEvent } from './cricketEngine';
import { FORMAT_TEMPLATES } from './formats';
import {
  DeliveryEvent,
  DismissalType,
  ExtraType,
  MatchConfig,
  NoballExtraKind,
  Player,
  ShotZone,
  Team,
} from './types';

const SAVED_TEAMS_KEY = 'overlog_saved_teams_v2';

export function createStarterTeam(
  label: string,
  shortCode: string,
  color: string,
  size = 11
): Team {
  const code = shortCode.toUpperCase().slice(0, 4) || 'TM';
  const uid = `${code.toLowerCase()}_starter`;
  const players: Player[] = Array.from({ length: size }, (_, i) => {
    const role: Player['role'] =
      i === 4
        ? 'keeper'
        : i < 4
          ? 'batter'
          : i < 7
            ? 'all_rounder'
            : 'bowler';
    return {
      id: `${uid}_p${i + 1}`,
      name: `${label} ${i + 1}`,
      shortName: `${code} ${i + 1}`,
      role,
      battingStyle: 'RHB',
      bowlingStyle: role === 'bowler' || role === 'all_rounder' ? 'RM' : undefined,
      isCaptain: i === 0,
      isWicketkeeper: i === 4,
    };
  });
  return {
    id: `team_${uid}`,
    name: label,
    shortCode: code,
    color,
    captainId: players[0]?.id,
    wicketkeeperId: players[4]?.id ?? players[0]?.id,
    players,
    substitutes: [],
  };
}

export function loadSavedTeams(): Team[] {
  try {
    const raw = window.localStorage.getItem(SAVED_TEAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Team[];
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Fallback to empty team library
  }
  return [];
}

export function saveTeamsLibrary(teams: Team[]): void {
  safeLocalStorageWrite(SAVED_TEAMS_KEY, 'saved_teams', teams);
  void idbWrite('saved_teams', teams);
}

export function getPlayerRoleTags(team: Team, playerId: string): string {
  const player =
    team.players.find((p) => p.id === playerId) ??
    team.substitutes?.find((p) => p.id === playerId);
  const isCap = team.captainId === playerId || player?.isCaptain;
  const isWk =
    team.wicketkeeperId === playerId ||
    player?.isWicketkeeper ||
    (!team.wicketkeeperId && player?.role === 'keeper');
  const tags: string[] = [];
  if (isCap) tags.push('(C)');
  if (isWk) tags.push('(WK)');
  return tags.length > 0 ? ` ${tags.join(' ')}` : '';
}

export interface SeededBallInput {
  innings?: number;
  bowlerId?: string;
  runsOffBat?: number;
  extraType?: ExtraType;
  extraRuns?: number;
  noballExtraKind?: NoballExtraKind;
  wicketType?: DismissalType;
  dismissedEnd?: 'striker' | 'non_striker';
  fielderId?: string | null;
  shotZone?: ShotZone | null;
  crossingsCompleted?: boolean;
  incomingBatterId?: string | null;
  nextBowlerId?: string | null;
  penaltyReason?: string;
}

/**
 * Helper to deterministically construct valid DeliveryEvent sequences
 * by replaying through the state engine for each ball.
 */
export function buildEventsFromScript(
  config: MatchConfig,
  script: SeededBallInput[],
  baseTimestampIso = '2026-12-12T14:00:00.000Z'
): DeliveryEvent[] {
  const events: DeliveryEvent[] = [];
  const baseMs = Date.parse(baseTimestampIso);

  script.forEach((step, index) => {
    const inn = step.innings ?? 1;
    const state = computeMatchState(config, events, inn);
    const active = state.inningsMap[inn];

    const strikerId = active.strikerId ?? active.battingTeam.players[0].id;
    const nonStrikerId = active.nonStrikerId ?? active.battingTeam.players[1].id;
    const bowlerId = step.bowlerId ?? active.currentBowlerId ?? active.bowlingTeam.players[10].id;

    const extraType: ExtraType = step.extraType ?? 'none';
    const wicketType: DismissalType = step.wicketType ?? 'none';
    const runsOffBat = step.runsOffBat ?? 0;
    const extraRuns = step.extraRuns ?? 0;
    const isLegal = isLegalDeliveryForEvent(extraType, wicketType, config.rules);

    let dismissedPlayerId: string | null = null;
    if (wicketType !== 'none') {
      dismissedPlayerId = step.dismissedEnd === 'non_striker' ? nonStrikerId : strikerId;
    }

    const ev: DeliveryEvent = Object.freeze({
      eventId: `evt_${config.matchId}_${String(index + 1).padStart(4, '0')}`,
      matchId: config.matchId,
      innings: inn,
      over: active.nextOver,
      ballInOver: active.nextBallInOver,
      strikerId,
      nonStrikerId,
      bowlerId,
      runsOffBat,
      extraType,
      extraRuns,
      isLegalDelivery: isLegal,
      wicketType,
      dismissedPlayerId,
      fielderId: step.fielderId ?? null,
      shotZone: step.shotZone ?? null,
      timestamp: new Date(baseMs + index * 32000).toISOString(),
      noballExtraKind: step.noballExtraKind,
      crossingsCompleted: step.crossingsCompleted,
      incomingBatterId: step.incomingBatterId ?? undefined,
      nextBowlerId: step.nextBowlerId ?? undefined,
      penaltyReason: step.penaltyReason,
    });

    events.push(ev);
  });

  return events;
}

export function createDefaultConfig(overrides?: Partial<MatchConfig>): MatchConfig {
  const format = overrides?.format ?? 'T20';
  const template = FORMAT_TEMPLATES[format];
  const defaultTeamA = createStarterTeam('Home XI', 'HOM', '#10B981');
  const defaultTeamB = createStarterTeam('Visitors XI', 'VIS', '#3B82F6');
  const teamA = overrides?.teamA ?? defaultTeamA;
  const teamB = overrides?.teamB ?? defaultTeamB;

  return {
    matchId: overrides?.matchId ?? 'match_initial',
    title: overrides?.title ?? `${teamA.name} vs ${teamB.name}`,
    venue: overrides?.venue ?? 'Main Ground',
    format,
    totalOvers: overrides?.totalOvers ?? template.totalOvers,
    maxOversPerBowler: overrides?.maxOversPerBowler ?? template.maxOversPerBowler,
    powerplays: overrides?.powerplays ?? template.powerplays.map((p) => ({ ...p })),
    teamA,
    teamB,
    battingFirstTeamId: overrides?.battingFirstTeamId ?? teamA.id,
    tossWinnerTeamId: overrides?.tossWinnerTeamId ?? teamA.id,
    tossDecision: overrides?.tossDecision ?? 'bat',
    catchRuleVersion: overrides?.catchRuleVersion ?? 'modern_2022',
    rules: overrides?.rules,
    dlsOverride: overrides?.dlsOverride ?? {
      enabled: false,
      revisedOvers: template.totalOvers,
      revisedTarget: 120,
      note: '',
    },
  };
}
