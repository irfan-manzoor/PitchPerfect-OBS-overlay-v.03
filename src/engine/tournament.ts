import { idbWrite, safeLocalStorageWrite } from '../services/offlineStorage';
import { computeMatchState, isLegalDeliveryForEvent } from './cricketEngine';
import {
  buildDefaultCustomPowerplays,
  DISMISSAL_META,
  FORMAT_TEMPLATES,
  formatOvers,
  suggestMaxOversPerBowler,
} from './formats';
import {
  DeliveryEvent,
  DismissalType,
  ExtraType,
  MatchConfig,
  MatchFormat,
  ShotZone,
  Team,
} from './types';

export type TournamentFormat =
  | 'round_robin'
  | 'group_knockout'
  | 'ipl_playoffs';

export type FixtureStage =
  | 'league'
  | 'group_a'
  | 'group_b'
  | 'semi_1'
  | 'semi_2'
  | 'qualifier_1'
  | 'eliminator'
  | 'qualifier_2'
  | 'final';

export type FixtureStatus = 'scheduled' | 'live' | 'completed' | 'no_result';

export interface TournamentFixture {
  id: string;
  matchNumber: number;
  stage: FixtureStage;
  group?: 'A' | 'B';
  label: string;
  teamAId: string | null;
  teamBId: string | null;
  homeSeedLabel?: string;
  awaySeedLabel?: string;
  venue?: string;
  scheduledAt?: string;
  manualTeamsOverride?: boolean;
  isCustom?: boolean;
  progressionWarning?: string;
  status: FixtureStatus;
  config: MatchConfig | null;
  events: DeliveryEvent[];
  winnerTeamId: string | null;
  loserTeamId: string | null;
  isTied: boolean;
  resultText: string;
  teamASummary?: string;
  teamBSummary?: string;
}

export interface Tournament {
  id: string;
  name: string;
  season: string;
  format: TournamentFormat;
  matchFormat: MatchFormat;
  totalOvers: number;
  maxOversPerBowler: number;
  doubleRoundRobin: boolean;
  teams: Team[];
  groupAssignments: Record<string, 'A' | 'B'>;
  fixtures: TournamentFixture[];
  createdAt: string;
}

export interface PointsTableRow {
  team: Team;
  group: 'A' | 'B' | 'ALL';
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  runsFor: number;
  oversForDecimal: number;
  oversForDisplay: string;
  runsAgainst: number;
  oversAgainstDecimal: number;
  oversAgainstDisplay: string;
  nrr: number;
  recentForm: ('W' | 'L' | 'T' | 'NR')[];
  allOutQuotaAdjustments: number;
}

export interface BattingLeaderboardEntry {
  playerId: string;
  playerName: string;
  shortName: string;
  teamId: string;
  teamShortCode: string;
  teamColor: string;
  matches: number;
  innings: number;
  notOuts: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  highestScore: number;
  highestNotOut: boolean;
  average: number;
  strikeRate: number;
  fifties: number;
  hundreds: number;
}

export interface BowlingLeaderboardEntry {
  playerId: string;
  playerName: string;
  shortName: string;
  teamId: string;
  teamShortCode: string;
  teamColor: string;
  matches: number;
  innings: number;
  legalBalls: number;
  oversDecimal: number;
  oversDisplay: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  dots: number;
  economy: number;
  average: number;
  bestWickets: number;
  bestRuns: number;
  bestDisplay: string;
  threeWickets: number;
}

export interface MVPLeaderboardEntry {
  playerId: string;
  playerName: string;
  shortName: string;
  teamId: string;
  teamShortCode: string;
  teamColor: string;
  matches: number;
  runs: number;
  wickets: number;
  maidens: number;
  fours: number;
  sixes: number;
  catchesAndStumpings: number;
  runOuts: number;
  potmAwards: number;
  battingPoints: number;
  bowlingPoints: number;
  fieldingPoints: number;
  potmPoints: number;
  totalPoints: number;
}

export interface TournamentLeaderboards {
  mostRuns: BattingLeaderboardEntry[];
  mostWickets: BowlingLeaderboardEntry[];
  bestEconomy: BowlingLeaderboardEntry[];
  mostSixes: BattingLeaderboardEntry[];
  mvp: MVPLeaderboardEntry[];
}

export interface TournamentsStoreState {
  tournaments: Tournament[];
  activeTournamentId: string;
}

const TOURNAMENTS_STORAGE_KEY = 'overlog_tournaments_v2';

const VENUES = [
  'Main Ground',
  'Pitch 1',
  'North Oval',
  'East Pavilion',
  'Center Turf',
  'West Ground',
];

export const TOURNAMENT_FORMAT_META: Record<
  TournamentFormat,
  {
    label: string;
    shortLabel: string;
    description: string;
    minTeams: number;
    qualifierCount: number;
  }
> = {
  round_robin: {
    label: 'Round-Robin League',
    shortLabel: 'League',
    description: 'Every team plays all others; #1 finishes champion on points & NRR.',
    minTeams: 3,
    qualifierCount: 1,
  },
  group_knockout: {
    label: 'Group Stage + Knockouts',
    shortLabel: 'Groups + KO',
    description: 'Two groups (A & B) feed Semi-Finals (A1 vs B2, B1 vs A2) and Final.',
    minTeams: 4,
    qualifierCount: 2,
  },
  ipl_playoffs: {
    label: 'IPL-Style Playoffs',
    shortLabel: 'IPL Playoffs',
    description: 'Single table top 4 enter Qualifier 1, Eliminator, Qualifier 2 & Final.',
    minTeams: 4,
    qualifierCount: 4,
  },
};

export function createMatchConfigForTeams(
  matchId: string,
  title: string,
  venue: string,
  matchFormat: MatchFormat,
  totalOvers: number,
  maxOversPerBowler: number,
  teamA: Team,
  teamB: Team,
  tossWinnerTeamId?: string,
  tossDecision: 'bat' | 'bowl' = 'bat'
): MatchConfig {
  const safeOvers = Math.max(1, Math.floor(totalOvers));
  const safeMaxBowler = Math.max(1, Math.min(safeOvers, Math.floor(maxOversPerBowler)));
  const template = FORMAT_TEMPLATES[matchFormat];
  const powerplays =
    matchFormat === 'CUSTOM' || safeOvers !== template.totalOvers
      ? buildDefaultCustomPowerplays(safeOvers)
      : template.powerplays.map((p) => ({ ...p }));

  const winner = tossWinnerTeamId ?? teamA.id;
  const battingFirstTeamId =
    tossDecision === 'bat'
      ? winner
      : winner === teamA.id
        ? teamB.id
        : teamA.id;

  return {
    matchId,
    title,
    venue,
    format: matchFormat,
    totalOvers: safeOvers,
    maxOversPerBowler: safeMaxBowler,
    powerplays,
    teamA,
    teamB,
    battingFirstTeamId,
    tossWinnerTeamId: winner,
    tossDecision,
    catchRuleVersion: 'modern_2022',
    dlsOverride: {
      enabled: false,
      revisedOvers: Math.max(1, Math.floor(safeOvers * 0.75)),
      revisedTarget: Math.max(20, safeOvers * 7),
      note: '',
    },
  };
}

/**
 * Circle/Berger round-robin pairings generator.
 * Ensures evenly distributed rest and alternating home/away teams.
 */
function generateRoundRobinPairings(
  teamIds: string[],
  doubleRoundRobin: boolean
): Array<[string, string]> {
  if (teamIds.length < 2) return [];
  const ids = [...teamIds];
  const hasBye = ids.length % 2 === 1;
  if (hasBye) ids.push('__BYE__');

  const n = ids.length;
  const rounds = n - 1;
  const firstLeg: Array<[string, string]> = [];

  const rot = [...ids];
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const t1 = rot[i];
      const t2 = rot[n - 1 - i];
      if (t1 !== '__BYE__' && t2 !== '__BYE__') {
        if ((r + i) % 2 === 0) {
          firstLeg.push([t1, t2]);
        } else {
          firstLeg.push([t2, t1]);
        }
      }
    }
    const fixed = rot[0];
    const last = rot.pop()!;
    rot.splice(1, 0, last);
    rot[0] = fixed;
  }

  if (!doubleRoundRobin) return firstLeg;
  const secondLeg = firstLeg.map(([a, b]): [string, string] => [b, a]);
  return [...firstLeg, ...secondLeg];
}

function fractionalOversToDisplay(decimalOvers: number): string {
  const totalBalls = Math.round(decimalOvers * 6);
  return formatOvers(totalBalls);
}

/**
 * Computes official NRR & Points Table from tournament league/group fixtures.
 * Enforces ICC All-Out Rule: if a team is bowled all out prior to completing
 * its allotted overs quota, the full quota of overs is used as the denominator.
 * Super Overs are excluded from NRR while determining W/L points (2 vs 0) if played.
 */
export function computePointsTable(
  tournament: Tournament,
  groupFilter: 'ALL' | 'A' | 'B' = 'ALL'
): PointsTableRow[] {
  const teamMap = new Map<string, Team>();
  tournament.teams.forEach((t) => teamMap.set(t.id, t));

  const targetTeams =
    groupFilter === 'ALL'
      ? tournament.teams
      : tournament.teams.filter(
          (t) => tournament.groupAssignments[t.id] === groupFilter
        );

  interface Accum {
    team: Team;
    group: 'A' | 'B' | 'ALL';
    played: number;
    won: number;
    lost: number;
    tied: number;
    noResult: number;
    points: number;
    runsFor: number;
    oversForDecimal: number;
    runsAgainst: number;
    oversAgainstDecimal: number;
    recentForm: ('W' | 'L' | 'T' | 'NR')[];
    allOutQuotaAdjustments: number;
  }

  const accMap = new Map<string, Accum>();
  targetTeams.forEach((team) => {
    accMap.set(team.id, {
      team,
      group:
        tournament.format === 'group_knockout'
          ? tournament.groupAssignments[team.id] ?? 'A'
          : 'ALL',
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      noResult: 0,
      points: 0,
      runsFor: 0,
      oversForDecimal: 0,
      runsAgainst: 0,
      oversAgainstDecimal: 0,
      recentForm: [],
      allOutQuotaAdjustments: 0,
    });
  });

  const groupFixtures = tournament.fixtures.filter((f) => {
    if (
      f.stage !== 'league' &&
      f.stage !== 'group_a' &&
      f.stage !== 'group_b'
    ) {
      return false;
    }
    if (groupFilter === 'A' && f.stage !== 'group_a') return false;
    if (groupFilter === 'B' && f.stage !== 'group_b') return false;
    return f.status === 'completed' || f.status === 'no_result';
  });

  const h2hPoints = new Map<string, Map<string, number>>();
  const h2hWins = new Map<string, Map<string, number>>();
  const addH2H = (t1: string, t2: string, pts: number, win: number) => {
    let pMap = h2hPoints.get(t1);
    if (!pMap) {
      pMap = new Map<string, number>();
      h2hPoints.set(t1, pMap);
    }
    pMap.set(t2, (pMap.get(t2) ?? 0) + pts);

    let wMap = h2hWins.get(t1);
    if (!wMap) {
      wMap = new Map<string, number>();
      h2hWins.set(t1, wMap);
    }
    wMap.set(t2, (wMap.get(t2) ?? 0) + win);
  };

  groupFixtures.forEach((fix) => {
    if (!fix.teamAId || !fix.teamBId) return;
    const accA = accMap.get(fix.teamAId);
    const accB = accMap.get(fix.teamBId);
    if (!accA && !accB) return;

    if (fix.status === 'no_result') {
      if (accA) {
        accA.played += 1;
        accA.noResult += 1;
        accA.points += 1;
        accA.recentForm.push('NR');
      }
      if (accB) {
        accB.played += 1;
        accB.noResult += 1;
        accB.points += 1;
        accB.recentForm.push('NR');
      }
      if (accA && accB) {
        addH2H(fix.teamAId, fix.teamBId, 1, 0);
        addH2H(fix.teamBId, fix.teamAId, 1, 0);
      }
      return;
    }

    if (!fix.config) return;
    const computed = computeMatchState(fix.config, fix.events);
    if (computed.status === 'no_result') {
      if (accA) {
        accA.played += 1;
        accA.noResult += 1;
        accA.points += 1;
        accA.recentForm.push('NR');
      }
      if (accB) {
        accB.played += 1;
        accB.noResult += 1;
        accB.points += 1;
        accB.recentForm.push('NR');
      }
      if (accA && accB) {
        addH2H(fix.teamAId, fix.teamBId, 1, 0);
        addH2H(fix.teamBId, fix.teamAId, 1, 0);
      }
      return;
    }

    const inn1 = computed.inningsMap[1];
    const inn2 = computed.inningsMap[2];

    if (!inn1 || !inn2) return;

    const batFirstAcc = accMap.get(inn1.battingTeam.id);
    const batSecondAcc = accMap.get(inn2.battingTeam.id);

    // Points & W/L/T
    if (computed.status === 'tied' || fix.isTied || (!computed.winnerTeamId && inn1.runs === inn2.runs)) {
      if (batFirstAcc) {
        batFirstAcc.played += 1;
        batFirstAcc.tied += 1;
        batFirstAcc.points += 1;
        batFirstAcc.recentForm.push('T');
      }
      if (batSecondAcc) {
        batSecondAcc.played += 1;
        batSecondAcc.tied += 1;
        batSecondAcc.points += 1;
        batSecondAcc.recentForm.push('T');
      }
      if (batFirstAcc && batSecondAcc) {
        addH2H(inn1.battingTeam.id, inn2.battingTeam.id, 1, 0);
        addH2H(inn2.battingTeam.id, inn1.battingTeam.id, 1, 0);
      }
    } else if (computed.winnerTeamId) {
      const winnerIsFirst = computed.winnerTeamId === inn1.battingTeam.id;
      if (batFirstAcc) {
        batFirstAcc.played += 1;
        if (winnerIsFirst) {
          batFirstAcc.won += 1;
          batFirstAcc.points += 2;
          batFirstAcc.recentForm.push('W');
        } else {
          batFirstAcc.lost += 1;
          batFirstAcc.recentForm.push('L');
        }
      }
      if (batSecondAcc) {
        batSecondAcc.played += 1;
        if (!winnerIsFirst) {
          batSecondAcc.won += 1;
          batSecondAcc.points += 2;
          batSecondAcc.recentForm.push('W');
        } else {
          batSecondAcc.lost += 1;
          batSecondAcc.recentForm.push('L');
        }
      }
      if (batFirstAcc && batSecondAcc) {
        const winId = winnerIsFirst ? inn1.battingTeam.id : inn2.battingTeam.id;
        const loseId = winnerIsFirst ? inn2.battingTeam.id : inn1.battingTeam.id;
        addH2H(winId, loseId, 2, 1);
        addH2H(loseId, winId, 0, 0);
      }
    }

    // NRR denominators (official ICC All-Out rule; DLS par adjustment if applicable)
    const inn1AllOut =
      inn1.completionReason === 'all_out' &&
      inn1.legalBalls < inn1.totalBallsAllowed;
    const inn2AllOut =
      inn2.completionReason === 'all_out' &&
      inn2.legalBalls < inn2.totalBallsAllowed;

    const inn1EffectiveOvers =
      inn1AllOut || inn1.completionReason === 'forfeited'
        ? inn1.totalOversAllowed
        : inn1.legalBalls / 6;

    const inn2EffectiveOvers =
      inn2AllOut || inn2.completionReason === 'forfeited'
        ? inn2.totalOversAllowed
        : inn2.legalBalls / 6;

    // Under ICC DLS rules, when Team 2 has revised overs/target, Team 1's score for NRR
    // is taken as (revisedTarget - 1) in revisedOvers.
    const team1RunsForNRR =
      inn2.isDlsApplied && inn2.target !== null
        ? Math.max(0, inn2.target - 1)
        : inn1.runs;
    const team1OversForNRR = inn2.isDlsApplied
      ? inn2.totalOversAllowed
      : inn1EffectiveOvers;

    if (batFirstAcc) {
      batFirstAcc.runsFor += team1RunsForNRR;
      batFirstAcc.oversForDecimal += team1OversForNRR;
      batFirstAcc.runsAgainst += inn2.runs;
      batFirstAcc.oversAgainstDecimal += inn2EffectiveOvers;
      if (inn1AllOut && !inn2.isDlsApplied) {
        batFirstAcc.allOutQuotaAdjustments += 1;
      }
    }

    if (batSecondAcc) {
      batSecondAcc.runsFor += inn2.runs;
      batSecondAcc.oversForDecimal += inn2EffectiveOvers;
      batSecondAcc.runsAgainst += team1RunsForNRR;
      batSecondAcc.oversAgainstDecimal += team1OversForNRR;
      if (inn2AllOut) {
        batSecondAcc.allOutQuotaAdjustments += 1;
      }
    }
  });

  const rows: PointsTableRow[] = Array.from(accMap.values()).map((acc) => {
    const forRate =
      acc.oversForDecimal > 0 ? acc.runsFor / acc.oversForDecimal : 0;
    const againstRate =
      acc.oversAgainstDecimal > 0
        ? acc.runsAgainst / acc.oversAgainstDecimal
        : 0;
    const nrr =
      acc.oversForDecimal > 0 || acc.oversAgainstDecimal > 0
        ? Math.round((forRate - againstRate) * 1000) / 1000
        : 0;

    return {
      team: acc.team,
      group: acc.group,
      played: acc.played,
      won: acc.won,
      lost: acc.lost,
      tied: acc.tied,
      noResult: acc.noResult,
      points: acc.points,
      runsFor: acc.runsFor,
      oversForDecimal: acc.oversForDecimal,
      oversForDisplay: fractionalOversToDisplay(acc.oversForDecimal),
      runsAgainst: acc.runsAgainst,
      oversAgainstDecimal: acc.oversAgainstDecimal,
      oversAgainstDisplay: fractionalOversToDisplay(acc.oversAgainstDecimal),
      nrr,
      recentForm: acc.recentForm.slice(-5),
      allOutQuotaAdjustments: acc.allOutQuotaAdjustments,
    };
  });

  // Sort order: Points -> NRR -> Head-to-Head -> Total Wins -> Team Name
  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.nrr !== a.nrr) return b.nrr - a.nrr;

    // Head-to-head tie-breaker among teams sharing exact (points, nrr)
    const tiedIds = rows
      .filter((r) => r.points === a.points && r.nrr === a.nrr)
      .map((r) => r.team.id);

    if (tiedIds.length > 2) {
      const miniPoints = (teamId: string) =>
        tiedIds.reduce(
          (sum, oppId) =>
            oppId === teamId ? sum : sum + (h2hPoints.get(teamId)?.get(oppId) ?? 0),
          0
        );
      const miniDiff = miniPoints(b.team.id) - miniPoints(a.team.id);
      if (miniDiff !== 0) return miniDiff;
    }

    const pairPtsDiff =
      (h2hPoints.get(b.team.id)?.get(a.team.id) ?? 0) -
      (h2hPoints.get(a.team.id)?.get(b.team.id) ?? 0);
    if (pairPtsDiff !== 0) return pairPtsDiff;

    const pairWinsDiff =
      (h2hWins.get(b.team.id)?.get(a.team.id) ?? 0) -
      (h2hWins.get(a.team.id)?.get(b.team.id) ?? 0);
    if (pairWinsDiff !== 0) return pairWinsDiff;

    if (b.won !== a.won) return b.won - a.won;
    return a.team.name.localeCompare(b.team.name);
  });

  return rows;
}

/**
 * Evaluates a fixture's computed state from its config & events and updates
 * status, winnerTeamId, loserTeamId, resultText, and short innings summaries.
 */
export function evaluateFixtureOutcome(
  fixture: TournamentFixture,
  teamsById: Map<string, Team>
): TournamentFixture {
  if (fixture.status === 'no_result') {
    return {
      ...fixture,
      winnerTeamId: null,
      loserTeamId: null,
      isTied: false,
      resultText: 'Match abandoned · No Result (1 pt each)',
    };
  }

  if (!fixture.config || fixture.events.length === 0) {
    const tA = fixture.teamAId ? teamsById.get(fixture.teamAId) : null;
    const tB = fixture.teamBId ? teamsById.get(fixture.teamBId) : null;
    return {
      ...fixture,
      status: 'scheduled',
      winnerTeamId: null,
      loserTeamId: null,
      isTied: false,
      resultText:
        tA && tB
          ? `${tA.shortCode} vs ${tB.shortCode} · Scheduled`
          : `${fixture.homeSeedLabel ?? 'TBD'} vs ${fixture.awaySeedLabel ?? 'TBD'}`,
      teamASummary: undefined,
      teamBSummary: undefined,
    };
  }

  const computed = computeMatchState(fixture.config, fixture.events);
  const inn1 = computed.inningsMap[1];
  const inn2 = computed.inningsMap[2];

  const getSummary = (teamId: string | null): string | undefined => {
    if (!teamId) return undefined;
    if (inn1 && inn1.battingTeam.id === teamId) {
      return `${inn1.runs}/${inn1.wickets} (${inn1.oversDisplay})`;
    }
    if (inn2 && inn2.battingTeam.id === teamId && (inn2.legalBalls > 0 || inn2.runs > 0 || inn2.wickets > 0)) {
      return `${inn2.runs}/${inn2.wickets} (${inn2.oversDisplay})`;
    }
    return undefined;
  };

  if (computed.status === 'no_result') {
    return {
      ...fixture,
      status: 'no_result',
      winnerTeamId: null,
      loserTeamId: null,
      isTied: false,
      resultText: computed.resultText,
      teamASummary: getSummary(fixture.teamAId),
      teamBSummary: getSummary(fixture.teamBId),
    };
  }

  if (computed.status === 'completed') {
    const winnerId = computed.winnerTeamId;
    const loserId =
      winnerId && fixture.teamAId && fixture.teamBId
        ? winnerId === fixture.teamAId
          ? fixture.teamBId
          : fixture.teamAId
        : null;
    return {
      ...fixture,
      status: 'completed',
      winnerTeamId: winnerId,
      loserTeamId: loserId,
      isTied: false,
      resultText: computed.resultText,
      teamASummary: getSummary(fixture.teamAId),
      teamBSummary: getSummary(fixture.teamBId),
    };
  }

  if (computed.status === 'tied') {
    const isKnockout =
      fixture.stage !== 'league' &&
      fixture.stage !== 'group_a' &&
      fixture.stage !== 'group_b';
    return {
      ...fixture,
      status: isKnockout ? 'live' : 'completed',
      winnerTeamId: null,
      loserTeamId: null,
      isTied: true,
      resultText: computed.resultText,
      teamASummary: getSummary(fixture.teamAId),
      teamBSummary: getSummary(fixture.teamBId),
    };
  }

  return {
    ...fixture,
    status: 'live',
    winnerTeamId: null,
    loserTeamId: null,
    isTied: false,
    resultText: computed.resultText,
    teamASummary: getSummary(fixture.teamAId),
    teamBSummary: getSummary(fixture.teamBId),
  };
}

/**
 * Resolves knockout / IPL playoff team slots dynamically once qualifying
 * group/league matches or earlier playoff matches have completed.
 */
export function resolveTournamentBrackets(tournament: Tournament): Tournament {
  const teamsById = new Map<string, Team>();
  tournament.teams.forEach((t) => teamsById.set(t.id, t));

  // First evaluate all existing fixtures
  let fixtures = tournament.fixtures.map((f) => evaluateFixtureOutcome(f, teamsById));

  const stageFixturesDone = (stages: FixtureStage[]) => {
    const relevant = fixtures.filter((f) => stages.includes(f.stage));
    return (
      relevant.length > 0 &&
      relevant.every((f) => f.status === 'completed' || f.status === 'no_result')
    );
  };

  const assignTeamsToFixture = (
    fix: TournamentFixture,
    teamAId: string | null,
    teamBId: string | null,
    upstreamWarningMsg: string
  ): TournamentFixture => {
    if (fix.manualTeamsOverride) {
      return fix.progressionWarning
        ? { ...fix, progressionWarning: undefined }
        : fix;
    }
    // Preserve matches with deliveries already recorded, but flag if upstream progression no longer matches
    if (fix.events.length > 0) {
      const mismatch = fix.teamAId !== teamAId || fix.teamBId !== teamBId;
      const nextWarning = mismatch ? upstreamWarningMsg : undefined;
      return fix.progressionWarning === nextWarning
        ? fix
        : { ...fix, progressionWarning: nextWarning };
    }
    if (
      fix.teamAId === teamAId &&
      fix.teamBId === teamBId &&
      (fix.config || (!teamAId && !teamBId)) &&
      !fix.progressionWarning
    ) {
      return fix;
    }
    const tA = teamAId ? teamsById.get(teamAId) ?? null : null;
    const tB = teamBId ? teamsById.get(teamBId) ?? null : null;
    const nextConfig =
      tA && tB
        ? createMatchConfigForTeams(
            fix.id,
            `${tournament.name} · ${fix.label}: ${tA.shortCode} vs ${tB.shortCode}`,
            fix.venue ?? VENUES[(fix.matchNumber - 1) % VENUES.length],
            tournament.matchFormat,
            tournament.totalOvers,
            tournament.maxOversPerBowler,
            tA,
            tB
          )
        : null;
    return evaluateFixtureOutcome(
      {
        ...fix,
        teamAId,
        teamBId,
        config: nextConfig,
        progressionWarning: undefined,
      },
      teamsById
    );
  };

  const updatedBase: Tournament = { ...tournament, fixtures };

  if (tournament.format === 'group_knockout') {
    const groupAReady = stageFixturesDone(['group_a']);
    const groupBReady = stageFixturesDone(['group_b']);
    const tableA = groupAReady ? computePointsTable(updatedBase, 'A') : [];
    const tableB = groupBReady ? computePointsTable(updatedBase, 'B') : [];

    const a1 = tableA[0]?.team.id ?? null;
    const a2 = tableA[1]?.team.id ?? null;
    const b1 = tableB[0]?.team.id ?? null;
    const b2 = tableB[1]?.team.id ?? null;

    fixtures = fixtures.map((f) => {
      if (f.stage === 'semi_1') {
        return assignTeamsToFixture(
          f,
          a1,
          b2,
          'Group standings changed or a group match was removed. Review Semi-Final 1 teams.'
        );
      }
      if (f.stage === 'semi_2') {
        return assignTeamsToFixture(
          f,
          b1,
          a2,
          'Group standings changed or a group match was removed. Review Semi-Final 2 teams.'
        );
      }
      return f;
    });

    const sf1 = fixtures.find((f) => f.stage === 'semi_1');
    const sf2 = fixtures.find((f) => f.stage === 'semi_2');
    const sf1Winner = sf1?.status === 'completed' ? sf1.winnerTeamId : null;
    const sf2Winner = sf2?.status === 'completed' ? sf2.winnerTeamId : null;

    fixtures = fixtures.map((f) => {
      if (f.stage === 'final') {
        return assignTeamsToFixture(
          f,
          sf1Winner,
          sf2Winner,
          'An upstream Semi-Final result was removed or changed. Review Final teams.'
        );
      }
      return f;
    });
  } else if (tournament.format === 'ipl_playoffs') {
    const leagueReady = stageFixturesDone(['league']);
    const table = leagueReady ? computePointsTable(updatedBase, 'ALL') : [];

    const s1 = table[0]?.team.id ?? null;
    const s2 = table[1]?.team.id ?? null;
    const s3 = table[2]?.team.id ?? null;
    const s4 = table[3]?.team.id ?? null;

    fixtures = fixtures.map((f) => {
      if (f.stage === 'qualifier_1') {
        return assignTeamsToFixture(
          f,
          s1,
          s2,
          'League standings changed or a match was removed. Review Qualifier 1 teams.'
        );
      }
      if (f.stage === 'eliminator') {
        return assignTeamsToFixture(
          f,
          s3,
          s4,
          'League standings changed or a match was removed. Review Eliminator teams.'
        );
      }
      return f;
    });

    const q1 = fixtures.find((f) => f.stage === 'qualifier_1');
    const elim = fixtures.find((f) => f.stage === 'eliminator');
    const q1Winner = q1?.status === 'completed' ? q1.winnerTeamId : null;
    const q1Loser = q1?.status === 'completed' ? q1.loserTeamId : null;
    const elimWinner = elim?.status === 'completed' ? elim.winnerTeamId : null;

    fixtures = fixtures.map((f) => {
      if (f.stage === 'qualifier_2') {
        return assignTeamsToFixture(
          f,
          q1Loser,
          elimWinner,
          'Qualifier 1 or Eliminator result was removed or changed. Review Qualifier 2 teams.'
        );
      }
      return f;
    });

    const q2 = fixtures.find((f) => f.stage === 'qualifier_2');
    const q2Winner = q2?.status === 'completed' ? q2.winnerTeamId : null;

    fixtures = fixtures.map((f) => {
      if (f.stage === 'final') {
        return assignTeamsToFixture(
          f,
          q1Winner,
          q2Winner,
          'Qualifier 1 or Qualifier 2 result was removed or changed. Review Final teams.'
        );
      }
      return f;
    });
  }

  return {
    ...tournament,
    fixtures,
  };
}

/**
 * Safely deletes a custom/unplayed fixture or resets a scheduled fixture's match result &
 * ball-by-ball event log back to Upcoming, then cascades bracket/NRR/standings recalculation.
 */
export function removeOrResetTournamentFixture(
  tournament: Tournament,
  fixtureId: string
): { tournament: Tournament; removedFixture: boolean } {
  const target = tournament.fixtures.find((f) => f.id === fixtureId);
  if (!target) {
    return { tournament, removedFixture: false };
  }

  const teamsById = new Map<string, Team>();
  tournament.teams.forEach((t) => teamsById.set(t.id, t));

  const isKnockout =
    target.stage !== 'league' &&
    target.stage !== 'group_a' &&
    target.stage !== 'group_b';

  // Custom-added fixtures (or unplayed scheduled league fixtures when explicitly deleted)
  // are removed from the tournament schedule; played/live generated fixtures are reset to Upcoming.
  const shouldRemoveCompletely =
    Boolean(target.isCustom) ||
    (target.status === 'scheduled' && target.events.length === 0 && !isKnockout);

  if (shouldRemoveCompletely) {
    const nextTournament = resolveTournamentBrackets({
      ...tournament,
      fixtures: tournament.fixtures.filter((f) => f.id !== fixtureId),
    });
    return { tournament: nextTournament, removedFixture: true };
  }

  const nextTeamAId = isKnockout && !target.manualTeamsOverride ? null : target.teamAId;
  const nextTeamBId = isKnockout && !target.manualTeamsOverride ? null : target.teamBId;
  const tA = nextTeamAId ? teamsById.get(nextTeamAId) ?? null : null;
  const tB = nextTeamBId ? teamsById.get(nextTeamBId) ?? null : null;

  const cleanConfig =
    tA && tB
      ? createMatchConfigForTeams(
          target.id,
          `${tournament.name} · ${target.label}: ${tA.shortCode} vs ${tB.shortCode}`,
          target.venue ?? target.config?.venue ?? VENUES[(target.matchNumber - 1) % VENUES.length],
          tournament.matchFormat,
          tournament.totalOvers,
          tournament.maxOversPerBowler,
          tA,
          tB
        )
      : null;

  const resetFixtures = tournament.fixtures.map((f) =>
    f.id === fixtureId
      ? {
          ...f,
          teamAId: nextTeamAId,
          teamBId: nextTeamBId,
          status: 'scheduled' as const,
          config: cleanConfig,
          events: [],
          winnerTeamId: null,
          loserTeamId: null,
          isTied: false,
          teamASummary: undefined,
          teamBSummary: undefined,
          progressionWarning: undefined,
          resultText:
            tA && tB
              ? `${tA.shortCode} vs ${tB.shortCode} · Scheduled`
              : `${f.homeSeedLabel ?? 'TBD'} vs ${f.awaySeedLabel ?? 'TBD'}`,
        }
      : f
  );

  return {
    tournament: resolveTournamentBrackets({
      ...tournament,
      fixtures: resetFixtures,
    }),
    removedFixture: false,
  };
}

export interface CreateTournamentParams {
  id?: string;
  name: string;
  season?: string;
  format: TournamentFormat;
  matchFormat: MatchFormat;
  totalOvers: number;
  maxOversPerBowler: number;
  doubleRoundRobin: boolean;
  teams: Team[];
}

export function createTournament(params: CreateTournamentParams): Tournament {
  const tournamentId = params.id ?? `trn_${Date.now().toString(36)}`;
  const season = params.season ?? '2026';
  const teams = params.teams;
  const teamsById = new Map<string, Team>();
  teams.forEach((t) => teamsById.set(t.id, t));

  const groupAssignments: Record<string, 'A' | 'B'> = {};
  const groupATeams: string[] = [];
  const groupBTeams: string[] = [];

  teams.forEach((t, idx) => {
    const grp: 'A' | 'B' = idx % 2 === 0 ? 'A' : 'B';
    groupAssignments[t.id] = grp;
    if (grp === 'A') groupATeams.push(t.id);
    else groupBTeams.push(t.id);
  });

  const fixtures: TournamentFixture[] = [];
  let matchCounter = 1;

  const pushMatch = (
    stage: FixtureStage,
    label: string,
    teamAId: string | null,
    teamBId: string | null,
    group?: 'A' | 'B',
    homeSeedLabel?: string,
    awaySeedLabel?: string
  ) => {
    const num = matchCounter++;
    const id = `${tournamentId}_m${String(num).padStart(2, '0')}`;
    const tA = teamAId ? teamsById.get(teamAId) ?? null : null;
    const tB = teamBId ? teamsById.get(teamBId) ?? null : null;
    const venue = VENUES[(num - 1) % VENUES.length];

    const config =
      tA && tB
        ? createMatchConfigForTeams(
            id,
            `${params.name} · ${label}: ${tA.shortCode} vs ${tB.shortCode}`,
            venue,
            params.matchFormat,
            params.totalOvers,
            params.maxOversPerBowler,
            tA,
            tB
          )
        : null;

    fixtures.push({
      id,
      matchNumber: num,
      stage,
      group,
      label,
      teamAId,
      teamBId,
      homeSeedLabel,
      awaySeedLabel,
      status: 'scheduled',
      config,
      events: [],
      winnerTeamId: null,
      loserTeamId: null,
      isTied: false,
      resultText:
        tA && tB
          ? `${tA.shortCode} vs ${tB.shortCode} · Scheduled`
          : `${homeSeedLabel ?? 'TBD'} vs ${awaySeedLabel ?? 'TBD'}`,
    });
  };

  if (params.format === 'round_robin') {
    const pairings = generateRoundRobinPairings(
      teams.map((t) => t.id),
      params.doubleRoundRobin
    );
    pairings.forEach(([a, b], idx) => {
      pushMatch('league', `Match ${idx + 1}`, a, b);
    });
  } else if (params.format === 'group_knockout') {
    const pairingsA = generateRoundRobinPairings(groupATeams, params.doubleRoundRobin);
    const pairingsB = generateRoundRobinPairings(groupBTeams, params.doubleRoundRobin);
    const maxLen = Math.max(pairingsA.length, pairingsB.length);
    for (let i = 0; i < maxLen; i++) {
      if (pairingsA[i]) {
        pushMatch('group_a', `Group A · M${i + 1}`, pairingsA[i][0], pairingsA[i][1], 'A');
      }
      if (pairingsB[i]) {
        pushMatch('group_b', `Group B · M${i + 1}`, pairingsB[i][0], pairingsB[i][1], 'B');
      }
    }
    pushMatch('semi_1', 'Semi-Final 1', null, null, undefined, 'Group A #1', 'Group B #2');
    pushMatch('semi_2', 'Semi-Final 2', null, null, undefined, 'Group B #1', 'Group A #2');
    pushMatch('final', 'Grand Final', null, null, undefined, 'Winner SF1', 'Winner SF2');
  } else if (params.format === 'ipl_playoffs') {
    const pairings = generateRoundRobinPairings(
      teams.map((t) => t.id),
      params.doubleRoundRobin
    );
    pairings.forEach(([a, b], idx) => {
      pushMatch('league', `Match ${idx + 1}`, a, b);
    });
    pushMatch('qualifier_1', 'Qualifier 1', null, null, undefined, 'Seed #1', 'Seed #2');
    pushMatch('eliminator', 'Eliminator', null, null, undefined, 'Seed #3', 'Seed #4');
    pushMatch('qualifier_2', 'Qualifier 2', null, null, undefined, 'Loser Q1', 'Winner Elim');
    pushMatch('final', 'Championship Final', null, null, undefined, 'Winner Q1', 'Winner Q2');
  }

  const base: Tournament = {
    id: tournamentId,
    name: params.name,
    season,
    format: params.format,
    matchFormat: params.matchFormat,
    totalOvers: Math.max(1, Math.floor(params.totalOvers)),
    maxOversPerBowler: Math.max(1, Math.floor(params.maxOversPerBowler)),
    doubleRoundRobin: params.doubleRoundRobin,
    teams,
    groupAssignments,
    fixtures,
    createdAt: new Date().toISOString(),
  };

  return resolveTournamentBrackets(base);
}

/**
 * Computes Tournament Leaderboards & MVP points across all completed/live fixtures.
 * Excludes Super Over innings from career/tournament batting & bowling tables per ICC convention.
 */
export function computeTournamentLeaderboards(
  tournament: Tournament,
  potmByMatch?: Record<string, { playerName: string; teamShortCode: string }>
): TournamentLeaderboards {
  const battingMap = new Map<
    string,
    {
      playerId: string;
      playerName: string;
      shortName: string;
      teamId: string;
      teamShortCode: string;
      teamColor: string;
      matches: Set<string>;
      innings: number;
      notOuts: number;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      highestScore: number;
      highestNotOut: boolean;
      fifties: number;
      hundreds: number;
      battingPoints: number;
    }
  >();

  const bowlingMap = new Map<
    string,
    {
      playerId: string;
      playerName: string;
      shortName: string;
      teamId: string;
      teamShortCode: string;
      teamColor: string;
      matches: Set<string>;
      innings: number;
      legalBalls: number;
      maidens: number;
      runsConceded: number;
      wickets: number;
      dots: number;
      bestWickets: number;
      bestRuns: number;
      threeWickets: number;
      bowlingPoints: number;
    }
  >();

  const fieldingMap = new Map<
    string,
    {
      playerId: string;
      playerName: string;
      shortName: string;
      teamId: string;
      teamShortCode: string;
      teamColor: string;
      matches: Set<string>;
      catchesAndStumpings: number;
      runOuts: number;
      fieldingPoints: number;
    }
  >();

  tournament.fixtures.forEach((fix) => {
    if (!fix.config || fix.events.length === 0 || fix.status === 'no_result') {
      return;
    }

    const computed = computeMatchState(fix.config, fix.events);

    [1, 2].forEach((innNum) => {
      const inn = computed.inningsMap[innNum];
      if (!inn || inn.ballSummaries.length === 0) return;

      // Batting aggregation
      inn.batters.forEach((b) => {
        if (!b.didBat && b.balls === 0) return;
        let entry = battingMap.get(b.playerId);
        if (!entry) {
          entry = {
            playerId: b.playerId,
            playerName: b.player.name,
            shortName: b.player.shortName,
            teamId: inn.battingTeam.id,
            teamShortCode: inn.battingTeam.shortCode,
            teamColor: inn.battingTeam.color,
            matches: new Set(),
            innings: 0,
            notOuts: 0,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            highestScore: 0,
            highestNotOut: false,
            fifties: 0,
            hundreds: 0,
            battingPoints: 0,
          };
          battingMap.set(b.playerId, entry);
        }

        entry.matches.add(fix.id);
        entry.innings += 1;
        const isNotOut = b.status === 'not_out' || b.status === 'retired_hurt';
        if (isNotOut) entry.notOuts += 1;
        entry.runs += b.runs;
        entry.balls += b.balls;
        entry.fours += b.fours;
        entry.sixes += b.sixes;

        if (
          b.runs > entry.highestScore ||
          (b.runs === entry.highestScore && isNotOut && !entry.highestNotOut)
        ) {
          entry.highestScore = b.runs;
          entry.highestNotOut = isNotOut;
        }

        let milestoneBonus = 0;
        if (b.runs >= 100) {
          entry.hundreds += 1;
          milestoneBonus = 20;
        } else if (b.runs >= 50) {
          entry.fifties += 1;
          milestoneBonus = 10;
        }

        entry.battingPoints +=
          b.runs + b.fours * 1 + b.sixes * 2 + milestoneBonus;
      });

      // Bowling aggregation
      inn.bowlers.forEach((bw) => {
        if (bw.legalBalls === 0 && bw.wides === 0 && bw.noballs === 0) return;
        let entry = bowlingMap.get(bw.playerId);
        if (!entry) {
          entry = {
            playerId: bw.playerId,
            playerName: bw.player.name,
            shortName: bw.player.shortName,
            teamId: inn.bowlingTeam.id,
            teamShortCode: inn.bowlingTeam.shortCode,
            teamColor: inn.bowlingTeam.color,
            matches: new Set(),
            innings: 0,
            legalBalls: 0,
            maidens: 0,
            runsConceded: 0,
            wickets: 0,
            dots: 0,
            bestWickets: -1,
            bestRuns: 999,
            threeWickets: 0,
            bowlingPoints: 0,
          };
          bowlingMap.set(bw.playerId, entry);
        }

        entry.matches.add(fix.id);
        entry.innings += 1;
        entry.legalBalls += bw.legalBalls;
        entry.maidens += bw.maidens;
        entry.runsConceded += bw.runsConceded;
        entry.wickets += bw.wickets;
        entry.dots += bw.dots;

        if (
          bw.wickets > entry.bestWickets ||
          (bw.wickets === entry.bestWickets && bw.runsConceded < entry.bestRuns)
        ) {
          entry.bestWickets = bw.wickets;
          entry.bestRuns = bw.runsConceded;
        }
        if (bw.wickets >= 3) {
          entry.threeWickets += 1;
        }

        entry.bowlingPoints +=
          bw.wickets * 15 +
          bw.maidens * 10 +
          bw.dots * 1 +
          (bw.wickets >= 3 ? 15 : 0);
      });

      // Fielding aggregation (catches, stumpings, run-outs)
      inn.ballSummaries.forEach((bs) => {
        const ev = bs.event;
        if (ev.wicketType === 'none' || !ev.fielderId) return;
        const fielder =
          inn.bowlingTeam.players.find((p) => p.id === ev.fielderId) ??
          inn.bowlingTeam.substitutes?.find((p) => p.id === ev.fielderId);
        if (!fielder) return;

        let fEntry = fieldingMap.get(fielder.id);
        if (!fEntry) {
          fEntry = {
            playerId: fielder.id,
            playerName: fielder.name,
            shortName: fielder.shortName,
            teamId: inn.bowlingTeam.id,
            teamShortCode: inn.bowlingTeam.shortCode,
            teamColor: inn.bowlingTeam.color,
            matches: new Set(),
            catchesAndStumpings: 0,
            runOuts: 0,
            fieldingPoints: 0,
          };
          fieldingMap.set(fielder.id, fEntry);
        }

        fEntry.matches.add(fix.id);
        if (ev.wicketType === 'caught' || ev.wicketType === 'stumped') {
          fEntry.catchesAndStumpings += 1;
          fEntry.fieldingPoints += 6;
        } else if (ev.wicketType === 'run_out') {
          fEntry.runOuts += 1;
          fEntry.fieldingPoints += 6;
        }
      });
    });
  });

  const battingEntries: BattingLeaderboardEntry[] = Array.from(
    battingMap.values()
  ).map((b) => {
    const dismissals = Math.max(0, b.innings - b.notOuts);
    return {
      playerId: b.playerId,
      playerName: b.playerName,
      shortName: b.shortName,
      teamId: b.teamId,
      teamShortCode: b.teamShortCode,
      teamColor: b.teamColor,
      matches: b.matches.size,
      innings: b.innings,
      notOuts: b.notOuts,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      highestScore: b.highestScore,
      highestNotOut: b.highestNotOut,
      average:
        dismissals > 0 ? Math.round((b.runs / dismissals) * 100) / 100 : b.runs,
      strikeRate:
        b.balls > 0 ? Math.round(((b.runs / b.balls) * 100) * 10) / 10 : 0,
      fifties: b.fifties,
      hundreds: b.hundreds,
    };
  });

  const bowlingEntries: BowlingLeaderboardEntry[] = Array.from(
    bowlingMap.values()
  ).map((bw) => {
    const oversDecimal = bw.legalBalls / 6;
    return {
      playerId: bw.playerId,
      playerName: bw.playerName,
      shortName: bw.shortName,
      teamId: bw.teamId,
      teamShortCode: bw.teamShortCode,
      teamColor: bw.teamColor,
      matches: bw.matches.size,
      innings: bw.innings,
      legalBalls: bw.legalBalls,
      oversDecimal,
      oversDisplay: formatOvers(bw.legalBalls),
      maidens: bw.maidens,
      runsConceded: bw.runsConceded,
      wickets: bw.wickets,
      dots: bw.dots,
      economy:
        oversDecimal > 0
          ? Math.round((bw.runsConceded / oversDecimal) * 100) / 100
          : 0,
      average:
        bw.wickets > 0
          ? Math.round((bw.runsConceded / bw.wickets) * 100) / 100
          : 0,
      bestWickets: Math.max(0, bw.bestWickets),
      bestRuns: bw.bestWickets >= 0 ? bw.bestRuns : 0,
      bestDisplay:
        bw.bestWickets >= 0 ? `${bw.bestWickets}/${bw.bestRuns}` : '0/0',
      threeWickets: bw.threeWickets,
    };
  });

  const mostRuns = [...battingEntries].sort((a, b) => {
    if (b.runs !== a.runs) return b.runs - a.runs;
    return b.strikeRate - a.strikeRate;
  });

  const mostSixes = [...battingEntries]
    .filter((b) => b.sixes > 0)
    .sort((a, b) => {
      if (b.sixes !== a.sixes) return b.sixes - a.sixes;
      return b.runs - a.runs;
    });

  const mostWickets = [...bowlingEntries].sort((a, b) => {
    if (b.wickets !== a.wickets) return b.wickets - a.wickets;
    return a.economy - b.economy;
  });

  // Best economy requires >= 12 legal balls (2 overs) if any bowler qualifies
  const hasTwoOversBowler = bowlingEntries.some((b) => b.legalBalls >= 12);
  const bestEconomy = [...bowlingEntries]
    .filter((b) => (hasTwoOversBowler ? b.legalBalls >= 12 : b.legalBalls > 0))
    .sort((a, b) => {
      if (a.economy !== b.economy) return a.economy - b.economy;
      return b.wickets - a.wickets;
    });

  // Combine MVP points (including Player of the Match awards when available)
  const potmCounts = new Map<string, number>();
  if (potmByMatch) {
    tournament.fixtures.forEach((fix) => {
      if (fix.status !== 'completed') return;
      const potm = potmByMatch[fix.id];
      if (!potm) return;
      const targetName = potm.playerName.trim().toLowerCase();
      const targetCode = potm.teamShortCode.trim().toLowerCase();
      const matchedBat = Array.from(battingMap.values()).find(
        (b) =>
          b.matches.has(fix.id) &&
          b.teamShortCode.toLowerCase() === targetCode &&
          (b.playerName.toLowerCase() === targetName ||
            b.shortName.toLowerCase() === targetName)
      );
      const matchedBowl = Array.from(bowlingMap.values()).find(
        (bw) =>
          bw.matches.has(fix.id) &&
          bw.teamShortCode.toLowerCase() === targetCode &&
          (bw.playerName.toLowerCase() === targetName ||
            bw.shortName.toLowerCase() === targetName)
      );
      const pid = matchedBat?.playerId ?? matchedBowl?.playerId;
      if (pid) {
        potmCounts.set(pid, (potmCounts.get(pid) ?? 0) + 1);
      }
    });
  }

  const allPlayerIds = new Set<string>([
    ...battingMap.keys(),
    ...bowlingMap.keys(),
    ...fieldingMap.keys(),
  ]);

  const mvp: MVPLeaderboardEntry[] = [];
  allPlayerIds.forEach((pid) => {
    const bat = battingMap.get(pid);
    const bowl = bowlingMap.get(pid);
    const field = fieldingMap.get(pid);
    const ref = bat ?? bowl ?? field;
    if (!ref) return;

    const matchSet = new Set<string>();
    bat?.matches.forEach((m) => matchSet.add(m));
    bowl?.matches.forEach((m) => matchSet.add(m));
    field?.matches.forEach((m) => matchSet.add(m));

    const batPts = bat?.battingPoints ?? 0;
    const bowlPts = bowl?.bowlingPoints ?? 0;
    const fieldPts = field?.fieldingPoints ?? 0;
    const potmAwards = potmCounts.get(pid) ?? 0;
    const potmPoints = potmAwards * 25;

    mvp.push({
      playerId: pid,
      playerName: ref.playerName,
      shortName: ref.shortName,
      teamId: ref.teamId,
      teamShortCode: ref.teamShortCode,
      teamColor: ref.teamColor,
      matches: matchSet.size,
      runs: bat?.runs ?? 0,
      wickets: bowl?.wickets ?? 0,
      maidens: bowl?.maidens ?? 0,
      fours: bat?.fours ?? 0,
      sixes: bat?.sixes ?? 0,
      catchesAndStumpings: field?.catchesAndStumpings ?? 0,
      runOuts: field?.runOuts ?? 0,
      potmAwards,
      battingPoints: batPts,
      bowlingPoints: bowlPts,
      fieldingPoints: fieldPts,
      potmPoints,
      totalPoints: batPts + bowlPts + fieldPts + potmPoints,
    });
  });

  mvp.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return b.wickets * 10 + b.runs - (a.wickets * 10 + a.runs);
  });

  return {
    mostRuns,
    mostWickets,
    bestEconomy,
    mostSixes,
    mvp,
  };
}

/**
 * Deterministic PRNG for realistic fast O(N) fixture simulation.
 */
function makeRng(seed: number): () => number {
  let state = (seed >>> 0) || 1337;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const SIM_ZONES: ShotZone[] = [
  'mid_wicket',
  'cover',
  'straight',
  'square_leg',
  'extra_cover',
  'point',
  'mid_on',
  'mid_off',
  'fine_leg',
  'third_man',
];

export interface SimulationProfile {
  inn1Aggression?: number; // 0.7..1.35
  inn2Aggression?: number;
  inn1AllOutCollapse?: boolean; // Forces an all-out collapse before full overs to showcase NRR rule
  inn2AllOutCollapse?: boolean;
  seed?: number;
}

/**
 * Fast O(N) single-pass generator producing valid immutable DeliveryEvent logs
 * for an entire match without repeated state recomputation.
 */
export function generateSimulatedMatchEvents(
  config: MatchConfig,
  profile: SimulationProfile = {}
): DeliveryEvent[] {
  const rng = makeRng(
    profile.seed ??
      config.matchId
        .split('')
        .reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
  );
  const events: DeliveryEvent[] = [];
  const baseMs = Date.parse('2026-12-10T14:00:00.000Z');
  let eventIdx = 0;
  let inn1Total = 0;

  const teamBattingFirst =
    config.battingFirstTeamId === config.teamA.id ? config.teamA : config.teamB;
  const teamBowlingFirst =
    config.battingFirstTeamId === config.teamA.id ? config.teamB : config.teamA;

  const playInnings = (
    innings: 1 | 2,
    batTeam: Team,
    bowlTeam: Team,
    target: number | null,
    aggression: number,
    forceCollapse: boolean
  ): number => {
    const batters = batTeam.players;
    const bowlersPool = [...bowlTeam.players]
      .reverse()
      .slice(0, Math.min(6, bowlTeam.players.length));
    const maxBowlerBalls = config.maxOversPerBowler * 6;
    const bowlerBalls = new Map<string, number>();
    bowlersPool.forEach((b) => bowlerBalls.set(b.id, 0));

    let strikerIdx = 0;
    let nonStrikerIdx = 1;
    let nextBatIdx = 2;
    let runs = 0;
    let wickets = 0;
    let legalBalls = 0;
    const maxWickets = Math.max(1, batters.length - 1);
    const totalBallsAllowed = config.totalOvers * 6;

    let lastBowlerId: string | null = null;
    let currentBowlerId = bowlersPool[0].id;
    let freeHit = false;

    const pickNextBowler = (prevId: string | null): string => {
      const eligible = bowlersPool.filter(
        (bw) =>
          bw.id !== prevId &&
          (bowlerBalls.get(bw.id) ?? 0) + 6 <= maxBowlerBalls
      );
      if (eligible.length > 0) {
        // Rotate evenly by fewest overs bowled
        eligible.sort(
          (a, b) => (bowlerBalls.get(a.id) ?? 0) - (bowlerBalls.get(b.id) ?? 0)
        );
        return eligible[0].id;
      }
      const fallback = bowlersPool.find((bw) => bw.id !== prevId) ?? bowlersPool[0];
      return fallback.id;
    };

    while (
      legalBalls < totalBallsAllowed &&
      wickets < maxWickets &&
      (target === null || runs < target)
    ) {
      if (legalBalls > 0 && legalBalls % 6 === 0) {
        currentBowlerId = pickNextBowler(lastBowlerId);
      }

      const currentOver = Math.floor(legalBalls / 6);
      const ballInOver = (legalBalls % 6) + 1;
      const striker = batters[strikerIdx];
      const nonStriker = batters[nonStrikerIdx];
      if (!striker || !nonStriker) break;

      const r = rng();
      let runsOffBat = 0;
      let extraType: ExtraType = 'none';
      let extraRuns = 0;
      let wicketType: DismissalType = 'none';
      let fielderId: string | null = null;
      let shotZone: ShotZone | null = null;

      // Collapse profile creates rapid wickets around overs 10..17
      const collapseBoost =
        forceCollapse && currentOver >= Math.floor(config.totalOvers * 0.45)
          ? 0.24
          : 0;
      const wicketProb = (0.044 + collapseBoost) / Math.max(0.75, aggression);

      if (!freeHit && r < wicketProb) {
        const wRoll = rng();
        if (wRoll < 0.48) {
          wicketType = 'caught';
          const fIdx = Math.floor(rng() * bowlTeam.players.length);
          fielderId = bowlTeam.players[fIdx].id;
        } else if (wRoll < 0.72) {
          wicketType = 'bowled';
        } else if (wRoll < 0.88) {
          wicketType = 'lbw';
        } else {
          wicketType = 'run_out';
          const fIdx = Math.floor(rng() * bowlTeam.players.length);
          fielderId = bowlTeam.players[fIdx].id;
        }
      } else if (r < wicketProb + 0.045) {
        extraType = 'wide';
        extraRuns = rng() < 0.88 ? 1 : 2;
      } else if (r < wicketProb + 0.065) {
        extraType = 'noball';
        extraRuns = 1;
        runsOffBat = rng() < 0.35 ? 4 : rng() < 0.65 ? 1 : 0;
        if (runsOffBat > 0) {
          shotZone = SIM_ZONES[Math.floor(rng() * SIM_ZONES.length)];
        }
      } else if (r < wicketProb + 0.085) {
        extraType = rng() < 0.6 ? 'legbye' : 'bye';
        extraRuns = 1;
      } else {
        const batRoll = Math.pow(rng(), 1 / Math.max(0.65, aggression));
        if (batRoll < 0.38) {
          runsOffBat = 0;
        } else if (batRoll < 0.75) {
          runsOffBat = 1;
        } else if (batRoll < 0.85) {
          runsOffBat = 2;
        } else if (batRoll < 0.95) {
          runsOffBat = 4;
        } else {
          runsOffBat = 6;
        }
        if (runsOffBat > 0) {
          shotZone = SIM_ZONES[Math.floor(rng() * SIM_ZONES.length)];
        }
      }

      const isLegal = isLegalDeliveryForEvent(extraType, wicketType);
      const totalAdded = runsOffBat + extraRuns;
      runs += totalAdded;

      const dismissedPlayerId = wicketType !== 'none' ? striker.id : null;

      // Determine incoming batter & next bowler lookahead metadata
      let incomingBatterId: string | undefined;
      if (wicketType !== 'none' && DISMISSAL_META[wicketType].countsAsTeamWicket) {
        wickets += 1;
        if (wickets < maxWickets && nextBatIdx < batters.length) {
          incomingBatterId = batters[nextBatIdx].id;
        }
      }

      if (isLegal) {
        legalBalls += 1;
        bowlerBalls.set(
          currentBowlerId,
          (bowlerBalls.get(currentBowlerId) ?? 0) + 1
        );
      }

      const isOverComplete = isLegal && legalBalls % 6 === 0;
      const innEndingNow =
        legalBalls >= totalBallsAllowed ||
        wickets >= maxWickets ||
        (target !== null && runs >= target);

      let nextBowlerId: string | undefined;
      if (isOverComplete && !innEndingNow) {
        lastBowlerId = currentBowlerId;
        nextBowlerId = pickNextBowler(currentBowlerId);
      }

      eventIdx += 1;
      events.push(
        Object.freeze({
          eventId: `evt_${config.matchId}_${String(eventIdx).padStart(4, '0')}`,
          matchId: config.matchId,
          innings,
          over: currentOver,
          ballInOver: ballInOver,
          strikerId: striker.id,
          nonStrikerId: nonStriker.id,
          bowlerId: currentBowlerId,
          runsOffBat,
          extraType,
          extraRuns,
          isLegalDelivery: isLegal,
          wicketType,
          dismissedPlayerId,
          fielderId,
          shotZone,
          timestamp: new Date(baseMs + eventIdx * 28000).toISOString(),
          incomingBatterId,
          nextBowlerId,
        })
      );

      // Update free hit
      if (extraType === 'noball') {
        freeHit = true;
      } else if (isLegal && freeHit) {
        freeHit = false;
      }

      // Advance batter pointers
      if (wicketType !== 'none') {
        if (wickets < maxWickets && nextBatIdx < batters.length) {
          strikerIdx = nextBatIdx;
          nextBatIdx += 1;
        }
      } else {
        let ran = 0;
        if (extraType === 'none') ran = runsOffBat;
        else if (extraType === 'wide') ran = Math.max(0, extraRuns - 1);
        else if (extraType === 'noball')
          ran = runsOffBat + Math.max(0, extraRuns - 1);
        else if (extraType === 'bye' || extraType === 'legbye') ran = extraRuns;

        if (ran % 2 === 1) {
          const tmp = strikerIdx;
          strikerIdx = nonStrikerIdx;
          nonStrikerIdx = tmp;
        }
      }

      if (isOverComplete) {
        const tmp = strikerIdx;
        strikerIdx = nonStrikerIdx;
        nonStrikerIdx = tmp;
        lastBowlerId = currentBowlerId;
      }
    }

    return runs;
  };

  inn1Total = playInnings(
    1,
    teamBattingFirst,
    teamBowlingFirst,
    null,
    profile.inn1Aggression ?? 1.0,
    Boolean(profile.inn1AllOutCollapse)
  );

  playInnings(
    2,
    teamBowlingFirst,
    teamBattingFirst,
    inn1Total + 1,
    profile.inn2Aggression ?? 1.0,
    Boolean(profile.inn2AllOutCollapse)
  );

  return events;
}

/**
 * Simulates a tournament fixture cleanly and resolves downstream brackets.
 */
export function simulateTournamentFixture(
  tournament: Tournament,
  fixtureId: string,
  profile?: SimulationProfile
): Tournament {
  const fix = tournament.fixtures.find((f) => f.id === fixtureId);
  if (!fix || !fix.teamAId || !fix.teamBId) return tournament;
  const teamA = tournament.teams.find((t) => t.id === fix.teamAId);
  const teamB = tournament.teams.find((t) => t.id === fix.teamBId);
  if (!teamA || !teamB) return tournament;

  const config =
    fix.config ??
    createMatchConfigForTeams(
      fix.id,
      `${tournament.name} · ${fix.label}: ${teamA.shortCode} vs ${teamB.shortCode}`,
      VENUES[(fix.matchNumber - 1) % VENUES.length],
      tournament.matchFormat,
      tournament.totalOvers,
      tournament.maxOversPerBowler,
      teamA,
      teamB
    );

  const events = generateSimulatedMatchEvents(config, {
    seed: fix.matchNumber * 919 + Date.now() % 1000,
    ...profile,
  });

  const updatedFixtures = tournament.fixtures.map((f) =>
    f.id === fixtureId
      ? {
          ...f,
          status: 'completed' as const,
          config,
          events,
        }
      : f
  );

  return resolveTournamentBrackets({
    ...tournament,
    fixtures: updatedFixtures,
  });
}

export function loadTournamentsState(): TournamentsStoreState {
  try {
    const raw = window.localStorage.getItem(TOURNAMENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TournamentsStoreState;
      if (parsed && Array.isArray(parsed.tournaments)) {
        return {
          tournaments: parsed.tournaments.map(resolveTournamentBrackets),
          activeTournamentId:
            parsed.activeTournamentId || parsed.tournaments[0]?.id || '',
        };
      }
    }
  } catch {
    // Fallback to clean empty state
  }
  return {
    tournaments: [],
    activeTournamentId: '',
  };
}

export function persistTournamentsState(state: TournamentsStoreState): void {
  safeLocalStorageWrite(TOURNAMENTS_STORAGE_KEY, 'tournaments', state);
  void idbWrite('tournaments', state);
}
