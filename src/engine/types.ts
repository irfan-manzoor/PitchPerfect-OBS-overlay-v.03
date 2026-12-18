export type MatchFormat = 'T20' | 'ODI' | 'CUSTOM';

export type ExtraType = 'none' | 'wide' | 'noball' | 'bye' | 'legbye' | 'penalty';

export type NoballExtraKind = 'none' | 'bye' | 'legbye';

export type DismissalType =
  | 'none'
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket'
  | 'retired_hurt'
  | 'retired_out'
  | 'obstructing_field'
  | 'timed_out';

export type ShotZone =
  | 'fine_leg'
  | 'square_leg'
  | 'mid_wicket'
  | 'mid_on'
  | 'long_on'
  | 'straight'
  | 'long_off'
  | 'mid_off'
  | 'extra_cover'
  | 'cover'
  | 'point'
  | 'third_man'
  | 'behind';

export type ShotDistance = 'ring' | 'outfield' | 'boundary' | 'maximum';

export type ShotBoundaryType = 'none' | 'four' | 'six';

export type CatchRuleVersion = 'modern_2022' | 'legacy_pre_2022';

export interface Player {
  id: string;
  name: string;
  shortName: string;
  role: 'batter' | 'all_rounder' | 'keeper' | 'bowler';
  battingStyle: string;
  bowlingStyle?: string;
  isCaptain?: boolean;
  isWicketkeeper?: boolean;
  isSubstitute?: boolean;
}

export interface Team {
  id: string;
  name: string;
  shortCode: string;
  color: string;
  players: Player[];
  substitutes?: Player[];
  captainId?: string;
  wicketkeeperId?: string;
}

export interface PowerplayPhase {
  id: string;
  label: string;
  startOver: number; // 1-indexed inclusive
  endOver: number; // 1-indexed inclusive
  maxFieldersOutside: number;
}

export interface DLSOverride {
  enabled: boolean;
  revisedOvers: number;
  revisedTarget: number;
  targetRuns?: number;
  revisedMaxOversPerBowler?: number;
  note?: string;
}

export interface InningsEndOverride {
  reason: 'declared' | 'forfeited' | 'abandoned';
  note?: string;
}

export interface MatchEndOverride {
  status: 'completed' | 'tied' | 'no_result';
  winnerTeamId?: string | null;
  reasonText?: string;
}

export interface MatchRulesSettings {
  superOverEnabled?: boolean;
  wideValue?: number;
  wideFinalOverValue?: number;
  noballValue?: number;
  noballFinalOverValue?: number;
  rebowlWides?: boolean;
  rebowlNoballs?: boolean;
}

export interface MatchConfig {
  matchId: string;
  title: string;
  venue: string;
  scheduledAt?: string;
  scorerName?: string;
  format: MatchFormat;
  totalOvers: number;
  maxOversPerBowler: number;
  powerplays: PowerplayPhase[];
  teamA: Team;
  teamB: Team;
  battingFirstTeamId: string;
  tossWinnerTeamId: string;
  tossDecision: 'bat' | 'bowl';
  catchRuleVersion: CatchRuleVersion;
  dlsOverride: DLSOverride;
  rules?: MatchRulesSettings;
  endedInnings?: Record<number, InningsEndOverride>;
  tieResolution?: 'pending' | 'super_over' | 'split_points';
  matchEndOverride?: MatchEndOverride;
}

/**
 * Immutable delivery event stored in the append-only match event log.
 * Core schema matches Phase 1 specification exactly.
 */
export interface DeliveryEvent {
  readonly eventId: string;
  readonly matchId: string;
  readonly innings: number; // 1, 2 = regular; 3, 4 = Super Over 1; 5, 6 = Super Over 2...
  readonly over: number; // 0-indexed completed overs prior to this delivery
  readonly ballInOver: number; // 1-indexed delivery slot in the over (1..6)
  readonly strikerId: string;
  readonly nonStrikerId: string;
  readonly bowlerId: string;
  readonly runsOffBat: number;
  readonly extraType: ExtraType;
  readonly extraRuns: number;
  readonly isLegalDelivery: boolean;
  readonly wicketType: DismissalType;
  readonly dismissedPlayerId: string | null;
  readonly fielderId: string | null;
  readonly shotZone: ShotZone | null;
  readonly shotDistance?: ShotDistance | null;
  readonly boundaryType?: ShotBoundaryType | null;
  readonly timestamp: string;
  // Optional rule-disambiguation metadata for combined/edge-case events
  readonly noballExtraKind?: NoballExtraKind;
  readonly crossingsCompleted?: boolean;
  readonly incomingBatterId?: string | null;
  readonly nextBowlerId?: string | null;
  readonly penaltyReason?: string;
  readonly isAllRun?: boolean;
}

export interface BatterStats {
  playerId: string;
  player: Player;
  battingOrder: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  minutes?: number;
  strikeRate: number;
  didBat: boolean;
  isAtCrease: boolean;
  isOnStrike: boolean;
  status: 'not_out' | 'out' | 'retired_hurt' | 'yet_to_bat';
  howOut: DismissalType;
  dismissalText: string;
}

export interface BowlerStats {
  playerId: string;
  player: Player;
  legalBalls: number;
  oversDisplay: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  dots: number;
  wides: number;
  noballs: number;
  quotaOvers: number;
  quotaRemainingBalls: number;
  isCurrentBowler: boolean;
  canBowlNextOver: boolean;
  ineligibleReason: string | null;
}

export interface ExtrasBreakdown {
  wides: number;
  noballs: number;
  byes: number;
  legbyes: number;
  penalty: number;
  total: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  oversDisplay: string;
  dismissedPlayerId: string;
  dismissedPlayerName: string;
  dismissalText: string;
  bowlerId: string | null;
  eventId: string;
}

export interface Partnership {
  id: string;
  wicketNumber: number; // 1 for opening, 2 for 2nd wicket, etc.
  batter1Id: string;
  batter2Id: string;
  batter1Name: string;
  batter2Name: string;
  runs: number;
  balls: number;
  batter1Runs: number;
  batter1Balls: number;
  batter2Runs: number;
  batter2Balls: number;
  isActive: boolean;
}

export interface ComputedBallSummary {
  event: DeliveryEvent;
  sequenceNumber: number;
  code: string;
  overLabel: string;
  totalRunsAdded: number;
  bowlerRunsCharged: number;
  teamScoreAfter: number;
  teamWicketsAfter: number;
  wasFreeHit: boolean;
  triggeredFreeHit: boolean;
  isBoundary: boolean;
  isWicket: boolean;
  isExtra: boolean;
  commentary: string;
  warnings: string[];
}

export interface OverSummary {
  overNumber: number; // 0-indexed
  displayOver: number; // 1-indexed
  bowlerId: string;
  bowlerName: string;
  balls: ComputedBallSummary[];
  legalBallsBowled: number;
  runsInOver: number;
  bowlerRunsInOver: number;
  wicketsInOver: number;
  isMaiden: boolean;
  isComplete: boolean;
  teamScoreAtEnd: number;
  teamWicketsAtEnd: number;
  cumulativeWickets: number;
  cumulativeLegalBalls: number;
  runRateAtEnd: number;
  requiredRunRateAtEnd: number | null;
  powerplayLabel: string | null;
}

export interface InningsState {
  inningsNumber: number;
  isSuperOver: boolean;
  superOverRound: number;
  battingTeam: Team;
  bowlingTeam: Team;
  totalOversAllowed: number;
  totalBallsAllowed: number;
  maxWickets: number;
  maxOversPerBowler: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  remainingBalls: number;
  oversDisplay: string;
  currentRunRate: number;
  target: number | null;
  runsNeeded: number | null;
  requiredRunRate: number | null;
  isDlsApplied: boolean;
  extras: ExtrasBreakdown;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  partnerships: Partnership[];
  activePartnership: Partnership | null;
  overs: OverSummary[];
  ballSummaries: ComputedBallSummary[];
  strikerId: string | null;
  nonStrikerId: string | null;
  currentBowlerId: string | null;
  lastCompletedBowlerId: string | null;
  isFreeHit: boolean;
  activePowerplay: PowerplayPhase | null;
  isComplete: boolean;
  completionReason:
    | 'all_out'
    | 'overs_complete'
    | 'target_reached'
    | 'declared'
    | 'forfeited'
    | 'abandoned'
    | null;
  requiresBowlerChange: boolean;
  requiresNewBatter: boolean;
  vacatedEnd: 'striker' | 'non_striker' | null;
  nextOver: number;
  nextBallInOver: number;
  availableBatters: Player[];
  eligibleBowlers: BowlerStats[];
  validationWarnings: string[];
}

export type MatchStatus =
  | 'in_progress'
  | 'innings_break'
  | 'tied'
  | 'super_over_break'
  | 'completed'
  | 'no_result';

export interface ComputedMatchState {
  config: MatchConfig;
  inningsMap: Record<number, InningsState>;
  inningsOrder: number[];
  activeInningsNumber: number;
  activeInnings: InningsState;
  status: MatchStatus;
  winnerTeamId: string | null;
  winnerTeamName: string | null;
  resultText: string;
  totalEvents: number;
  allWarnings: { eventId: string; sequenceNumber: number; message: string }[];
  canStartSecondInnings: boolean;
  canStartSuperOver: boolean;
  canSplitTiePoints: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}
