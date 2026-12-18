import {
  DismissalType,
  MatchFormat,
  PowerplayPhase,
  ShotBoundaryType,
  ShotDistance,
  ShotZone,
} from './types';

export interface FormatTemplate {
  format: MatchFormat;
  label: string;
  description: string;
  totalOvers: number;
  maxOversPerBowler: number;
  powerplays: PowerplayPhase[];
}

export const FORMAT_TEMPLATES: Record<MatchFormat, FormatTemplate> = {
  T20: {
    format: 'T20',
    label: 'T20',
    description: '20 overs · Max 4 overs/bowler · P1: 1–6',
    totalOvers: 20,
    maxOversPerBowler: 4,
    powerplays: [
      { id: 't20_p1', label: 'P1 (1–6)', startOver: 1, endOver: 6, maxFieldersOutside: 2 },
    ],
  },
  ODI: {
    format: 'ODI',
    label: 'ODI',
    description: '50 overs · Max 10 overs/bowler · P1: 1–10 · P2: 11–40 · P3: 41–50',
    totalOvers: 50,
    maxOversPerBowler: 10,
    powerplays: [
      { id: 'odi_p1', label: 'P1 (1–10)', startOver: 1, endOver: 10, maxFieldersOutside: 2 },
      { id: 'odi_p2', label: 'P2 (11–40)', startOver: 11, endOver: 40, maxFieldersOutside: 4 },
      { id: 'odi_p3', label: 'P3 (41–50)', startOver: 41, endOver: 50, maxFieldersOutside: 5 },
    ],
  },
  CUSTOM: {
    format: 'CUSTOM',
    label: 'Custom Overs',
    description: 'Configurable overs, bowler quota & powerplay phases',
    totalOvers: 10,
    maxOversPerBowler: 2,
    powerplays: [
      { id: 'cust_p1', label: 'P1 (1–3)', startOver: 1, endOver: 3, maxFieldersOutside: 2 },
    ],
  },
};

export const DISMISSAL_META: Record<
  DismissalType,
  {
    label: string;
    shortCode: string;
    creditedToBowler: boolean;
    countsAsTeamWicket: boolean;
    consumesLegalBall: boolean;
    requiresFielder: boolean;
    allowedOnFreeHit: boolean;
    allowedOnWide: boolean;
    allowedOnNoBall: boolean;
    canDismissNonStriker: boolean;
    supportsCrossing: boolean;
  }
> = {
  none: {
    label: 'Not Out / None',
    shortCode: '',
    creditedToBowler: false,
    countsAsTeamWicket: false,
    consumesLegalBall: true,
    requiresFielder: false,
    allowedOnFreeHit: true,
    allowedOnWide: true,
    allowedOnNoBall: true,
    canDismissNonStriker: false,
    supportsCrossing: false,
  },
  bowled: {
    label: 'Bowled',
    shortCode: 'b',
    creditedToBowler: true,
    countsAsTeamWicket: true,
    consumesLegalBall: true,
    requiresFielder: false,
    allowedOnFreeHit: false,
    allowedOnWide: false,
    allowedOnNoBall: false,
    canDismissNonStriker: false,
    supportsCrossing: false,
  },
  caught: {
    label: 'Caught',
    shortCode: 'c',
    creditedToBowler: true,
    countsAsTeamWicket: true,
    consumesLegalBall: true,
    requiresFielder: true,
    allowedOnFreeHit: false,
    allowedOnWide: false,
    allowedOnNoBall: false,
    canDismissNonStriker: false,
    supportsCrossing: true,
  },
  lbw: {
    label: 'LBW',
    shortCode: 'lbw',
    creditedToBowler: true,
    countsAsTeamWicket: true,
    consumesLegalBall: true,
    requiresFielder: false,
    allowedOnFreeHit: false,
    allowedOnWide: false,
    allowedOnNoBall: false,
    canDismissNonStriker: false,
    supportsCrossing: false,
  },
  run_out: {
    label: 'Run Out',
    shortCode: 'run out',
    creditedToBowler: false,
    countsAsTeamWicket: true,
    consumesLegalBall: true,
    requiresFielder: false,
    allowedOnFreeHit: true,
    allowedOnWide: true,
    allowedOnNoBall: true,
    canDismissNonStriker: true,
    supportsCrossing: true,
  },
  stumped: {
    label: 'Stumped',
    shortCode: 'st',
    creditedToBowler: true,
    countsAsTeamWicket: true,
    consumesLegalBall: true,
    requiresFielder: true,
    allowedOnFreeHit: false,
    allowedOnWide: true,
    allowedOnNoBall: false,
    canDismissNonStriker: false,
    supportsCrossing: false,
  },
  hit_wicket: {
    label: 'Hit Wicket',
    shortCode: 'hit wkt',
    creditedToBowler: true,
    countsAsTeamWicket: true,
    consumesLegalBall: true,
    requiresFielder: false,
    allowedOnFreeHit: false,
    allowedOnWide: true,
    allowedOnNoBall: false,
    canDismissNonStriker: false,
    supportsCrossing: false,
  },
  retired_hurt: {
    label: 'Retired Hurt',
    shortCode: 'ret. hurt',
    creditedToBowler: false,
    countsAsTeamWicket: false,
    consumesLegalBall: false,
    requiresFielder: false,
    allowedOnFreeHit: true,
    allowedOnWide: true,
    allowedOnNoBall: true,
    canDismissNonStriker: true,
    supportsCrossing: false,
  },
  retired_out: {
    label: 'Retired Out',
    shortCode: 'ret. out',
    creditedToBowler: false,
    countsAsTeamWicket: true,
    consumesLegalBall: false,
    requiresFielder: false,
    allowedOnFreeHit: true,
    allowedOnWide: true,
    allowedOnNoBall: true,
    canDismissNonStriker: true,
    supportsCrossing: false,
  },
  obstructing_field: {
    label: 'Obstructing Field',
    shortCode: 'obs. field',
    creditedToBowler: false,
    countsAsTeamWicket: true,
    consumesLegalBall: true,
    requiresFielder: false,
    allowedOnFreeHit: true,
    allowedOnWide: true,
    allowedOnNoBall: true,
    canDismissNonStriker: true,
    supportsCrossing: true,
  },
  timed_out: {
    label: 'Timed Out',
    shortCode: 'timed out',
    creditedToBowler: false,
    countsAsTeamWicket: true,
    consumesLegalBall: false,
    requiresFielder: false,
    allowedOnFreeHit: true,
    allowedOnWide: true,
    allowedOnNoBall: true,
    canDismissNonStriker: true,
    supportsCrossing: false,
  },
};

export const ALL_DISMISSAL_TYPES: DismissalType[] = [
  'bowled',
  'caught',
  'lbw',
  'run_out',
  'stumped',
  'hit_wicket',
  'retired_hurt',
  'retired_out',
  'obstructing_field',
  'timed_out',
];

export type WagonWheelZoneId =
  | 'fine_leg'
  | 'square_leg'
  | 'mid_wicket'
  | 'long_on'
  | 'straight'
  | 'long_off'
  | 'cover'
  | 'third_man';

export interface WagonWheelZoneDef {
  id: WagonWheelZoneId;
  label: string;
  short: string;
  side: 'off' | 'leg' | 'straight';
  /** RHB angles in SVG compass degrees (0 = top/behind keeper, 90 = right/leg, 180 = bottom/straight, 270 = left/off) */
  startDeg: number;
  endDeg: number;
  midDeg: number;
}

export const WAGON_WHEEL_ZONES: WagonWheelZoneDef[] = [
  {
    id: 'fine_leg',
    label: 'Fine Leg',
    short: 'FINE LEG',
    side: 'leg',
    startDeg: 0,
    endDeg: 58,
    midDeg: 29,
  },
  {
    id: 'square_leg',
    label: 'Deep Square Leg',
    short: 'SQ LEG',
    side: 'leg',
    startDeg: 58,
    endDeg: 98,
    midDeg: 78,
  },
  {
    id: 'mid_wicket',
    label: 'Deep Mid-Wicket',
    short: 'MID WKT',
    side: 'leg',
    startDeg: 98,
    endDeg: 132,
    midDeg: 115,
  },
  {
    id: 'long_on',
    label: 'Long On',
    short: 'LONG ON',
    side: 'leg',
    startDeg: 132,
    endDeg: 162,
    midDeg: 147,
  },
  {
    id: 'straight',
    label: 'Straight',
    short: 'STRAIGHT',
    side: 'straight',
    startDeg: 162,
    endDeg: 198,
    midDeg: 180,
  },
  {
    id: 'long_off',
    label: 'Long Off',
    short: 'LONG OFF',
    side: 'off',
    startDeg: 198,
    endDeg: 232,
    midDeg: 215,
  },
  {
    id: 'cover',
    label: 'Cover / Point',
    short: 'COVER / PT',
    side: 'off',
    startDeg: 232,
    endDeg: 298,
    midDeg: 265,
  },
  {
    id: 'third_man',
    label: 'Third Man',
    short: 'THIRD MAN',
    side: 'off',
    startDeg: 298,
    endDeg: 360,
    midDeg: 329,
  },
];

export const SHOT_ZONES: { id: ShotZone; label: string; short: string; angleDeg: number }[] = [
  { id: 'straight', label: 'Straight', short: 'STR', angleDeg: 180 },
  { id: 'long_on', label: 'Long On', short: 'LON', angleDeg: 147 },
  { id: 'mid_on', label: 'Mid-On', short: 'MON', angleDeg: 150 },
  { id: 'mid_wicket', label: 'Deep Mid-Wicket', short: 'MW', angleDeg: 115 },
  { id: 'square_leg', label: 'Deep Square Leg', short: 'SL', angleDeg: 78 },
  { id: 'fine_leg', label: 'Fine Leg', short: 'FL', angleDeg: 29 },
  { id: 'behind', label: 'Behind / Keeper', short: 'BHD', angleDeg: 0 },
  { id: 'third_man', label: 'Third Man', short: '3M', angleDeg: 329 },
  { id: 'point', label: 'Point', short: 'PT', angleDeg: 278 },
  { id: 'cover', label: 'Cover / Point', short: 'COV', angleDeg: 265 },
  { id: 'extra_cover', label: 'Extra Cover', short: 'XCV', angleDeg: 236 },
  { id: 'long_off', label: 'Long Off', short: 'LOF', angleDeg: 215 },
  { id: 'mid_off', label: 'Mid-Off', short: 'MOF', angleDeg: 208 },
];

export function isLeftHandedBatter(battingStyle?: string | null): boolean {
  if (!battingStyle) return false;
  const norm = battingStyle.trim().toUpperCase();
  return norm.startsWith('L') || norm.includes('LEFT');
}

export function getWagonWheelZoneForShotZone(zone: ShotZone): WagonWheelZoneId {
  switch (zone) {
    case 'fine_leg':
      return 'fine_leg';
    case 'square_leg':
      return 'square_leg';
    case 'mid_wicket':
      return 'mid_wicket';
    case 'long_on':
    case 'mid_on':
      return 'long_on';
    case 'straight':
      return 'straight';
    case 'long_off':
    case 'mid_off':
      return 'long_off';
    case 'cover':
    case 'extra_cover':
    case 'point':
      return 'cover';
    case 'third_man':
    case 'behind':
    default:
      return 'third_man';
  }
}

export function getShotZoneLabel(zone: ShotZone | null | undefined): string {
  if (!zone) return '—';
  return SHOT_ZONES.find((z) => z.id === zone)?.label ?? zone;
}

export function inferShotBoundaryType(
  runsOffBat: number,
  isAllRun?: boolean
): ShotBoundaryType {
  if (isAllRun) return 'none';
  if (runsOffBat === 4) return 'four';
  if (runsOffBat === 6) return 'six';
  return 'none';
}

export function inferShotDistance(
  runsOffBat: number,
  isAllRun?: boolean
): ShotDistance {
  if (!isAllRun && runsOffBat === 6) return 'maximum';
  if (!isAllRun && runsOffBat === 4) return 'boundary';
  if (runsOffBat >= 2) return 'outfield';
  return 'ring';
}

export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  const completed = Math.floor(safe / 6);
  const balls = safe % 6;
  return `${completed}.${balls}`;
}

export function getActivePowerplay(
  powerplays: PowerplayPhase[],
  currentOverZeroIndexed: number,
  isSuperOver: boolean
): PowerplayPhase | null {
  if (isSuperOver) return null;
  const overOneIndexed = currentOverZeroIndexed + 1;
  return (
    powerplays.find((pp) => overOneIndexed >= pp.startOver && overOneIndexed <= pp.endOver) ?? null
  );
}

export function buildDefaultCustomPowerplays(totalOvers: number): PowerplayPhase[] {
  const safe = Math.max(1, Math.floor(totalOvers));
  const p1End = Math.max(1, Math.min(safe, Math.round(safe * 0.3)));
  return [{ id: 'cust_p1', label: `P1 (1–${p1End})`, startOver: 1, endOver: p1End, maxFieldersOutside: 2 }];
}

export function suggestMaxOversPerBowler(totalOvers: number): number {
  return Math.max(1, Math.ceil(totalOvers / 5));
}
