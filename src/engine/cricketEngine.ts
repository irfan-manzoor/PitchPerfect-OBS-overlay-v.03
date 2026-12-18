import { DISMISSAL_META, formatOvers, getActivePowerplay } from './formats';
import {
  BatterStats,
  BowlerStats,
  ComputedBallSummary,
  ComputedMatchState,
  DeliveryEvent,
  DismissalType,
  ExtrasBreakdown,
  ExtraType,
  FallOfWicket,
  InningsState,
  MatchConfig,
  MatchRulesSettings,
  MatchStatus,
  OverSummary,
  Partnership,
  Player,
  Team,
  ValidationResult,
} from './types';

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function getResolvedMatchRules(config: MatchConfig): Required<MatchRulesSettings> {
  return {
    superOverEnabled: config.rules?.superOverEnabled ?? true,
    wideValue: Math.max(1, config.rules?.wideValue ?? 1),
    wideFinalOverValue: Math.max(1, config.rules?.wideFinalOverValue ?? 1),
    noballValue: Math.max(1, config.rules?.noballValue ?? 1),
    noballFinalOverValue: Math.max(1, config.rules?.noballFinalOverValue ?? 1),
    rebowlWides: config.rules?.rebowlWides ?? true,
    rebowlNoballs: config.rules?.rebowlNoballs ?? true,
  };
}

export function isLegalDeliveryForEvent(
  extraType: ExtraType,
  wicketType: DismissalType,
  rules?: MatchRulesSettings
): boolean {
  if (extraType === 'penalty') {
    return false;
  }
  if (wicketType !== 'none' && !DISMISSAL_META[wicketType].consumesLegalBall) {
    return false;
  }
  if (extraType === 'wide') {
    return rules?.rebowlWides === false;
  }
  if (extraType === 'noball') {
    return rules?.rebowlNoballs === false;
  }
  return true;
}

export function getTeamsForInnings(
  config: MatchConfig,
  inningsNumber: number
): { battingTeam: Team; bowlingTeam: Team; isSuperOver: boolean; superOverRound: number } {
  const firstTeam =
    config.battingFirstTeamId === config.teamA.id ? config.teamA : config.teamB;
  const secondTeam =
    firstTeam.id === config.teamA.id ? config.teamB : config.teamA;

  if (inningsNumber === 1) {
    return { battingTeam: firstTeam, bowlingTeam: secondTeam, isSuperOver: false, superOverRound: 0 };
  }
  if (inningsNumber === 2) {
    return { battingTeam: secondTeam, bowlingTeam: firstTeam, isSuperOver: false, superOverRound: 0 };
  }

  // Super Over rules: team batting second in regular match bats first in Super Over 1,
  // then alternates each subsequent Super Over round.
  const superOverRound = Math.ceil((inningsNumber - 2) / 2);
  const isFirstHalf = inningsNumber % 2 === 1;
  const battingTeam =
    superOverRound % 2 === 1
      ? isFirstHalf
        ? secondTeam
        : firstTeam
      : isFirstHalf
        ? firstTeam
        : secondTeam;
  const bowlingTeam = battingTeam.id === firstTeam.id ? secondTeam : firstTeam;

  return { battingTeam, bowlingTeam, isSuperOver: true, superOverRound };
}

function getPlayerById(team: Team, id: string | null): Player | undefined {
  if (!id) return undefined;
  return (
    team.players.find((p) => p.id === id) ??
    team.substitutes?.find((p) => p.id === id)
  );
}

export function formatDismissalText(
  event: DeliveryEvent,
  bowlingTeam: Team
): string {
  const wkt = event.wicketType;
  if (wkt === 'none') return 'not out';
  const bowler = getPlayerById(bowlingTeam, event.bowlerId);
  const isExplicitSub = event.fielderId === '__sub__';
  const fielder = isExplicitSub ? undefined : getPlayerById(bowlingTeam, event.fielderId);
  const isSubFielder = isExplicitSub || Boolean(fielder?.isSubstitute);
  const bName = bowler?.shortName ?? 'Bowler';
  const fName = fielder?.shortName ?? 'Fielder';

  switch (wkt) {
    case 'bowled':
      return `b ${bName}`;
    case 'caught':
      if (!isSubFielder && fielder && fielder.id === event.bowlerId) {
        return `c & b ${bName}`;
      }
      if (isSubFielder) {
        return `c sub b ${bName}`;
      }
      return fielder ? `c ${fName} b ${bName}` : `c sub b ${bName}`;
    case 'lbw':
      return `lbw b ${bName}`;
    case 'run_out':
      if (isSubFielder) {
        return 'run out (sub)';
      }
      return fielder ? `run out (${fName})` : 'run out';
    case 'stumped':
      if (isSubFielder) {
        return `st †sub b ${bName}`;
      }
      return fielder ? `st †${fName} b ${bName}` : `st † b ${bName}`;
    case 'hit_wicket':
      return `hit wkt b ${bName}`;
    case 'retired_hurt':
      return 'retd hurt';
    case 'retired_out':
      return 'retd out';
    case 'obstructing_field':
      return 'obstructing the field';
    case 'timed_out':
      return 'timed out';
    default:
      return wkt;
  }
}

export function formatBallCode(event: DeliveryEvent): string {
  const hasWicket =
    event.wicketType !== 'none' && DISMISSAL_META[event.wicketType].countsAsTeamWicket;
  const isRetHurt = event.wicketType === 'retired_hurt';

  let base = '';
  if (event.extraType === 'wide') {
    base = `${event.extraRuns}Wd`;
  } else if (event.extraType === 'noball') {
    const kind = event.noballExtraKind ?? 'none';
    const otherExtra = Math.max(0, event.extraRuns - 1);
    if (event.runsOffBat > 0) {
      base = `1NB+${event.runsOffBat}`;
    } else if (otherExtra > 0 && kind === 'bye') {
      base = `1NB+${otherExtra}B`;
    } else if (otherExtra > 0 && kind === 'legbye') {
      base = `1NB+${otherExtra}LB`;
    } else {
      base = '1NB';
    }
  } else if (event.extraType === 'bye') {
    base = `${event.extraRuns}B`;
  } else if (event.extraType === 'legbye') {
    base = `${event.extraRuns}LB`;
  } else if (event.extraType === 'penalty') {
    base = `${event.extraRuns}P`;
  } else {
    base = `${event.runsOffBat}`;
  }

  if (isRetHurt) return 'RH';
  if (event.wicketType === 'retired_out') return 'RO';
  if (event.wicketType === 'timed_out') return 'TO';
  if (hasWicket) {
    if (base === '0') return 'W';
    return `W+${base}`;
  }
  return base;
}

function buildCommentary(
  event: DeliveryEvent,
  battingTeam: Team,
  bowlingTeam: Team,
  totalRunsAdded: number
): string {
  const bowler = getPlayerById(bowlingTeam, event.bowlerId)?.shortName ?? 'Bowler';
  const striker = getPlayerById(battingTeam, event.strikerId)?.shortName ?? 'Striker';
  const dismissed = getPlayerById(battingTeam, event.dismissedPlayerId)?.shortName ?? striker;
  const zone = event.shotZone ? ` to ${event.shotZone.replace(/_/g, ' ')}` : '';

  if (event.wicketType === 'retired_hurt') {
    return `${dismissed} retires hurt`;
  }
  if (event.wicketType === 'retired_out') {
    return `${dismissed} retires out`;
  }
  if (event.wicketType === 'timed_out') {
    return `${dismissed} timed out`;
  }
  if (event.extraType === 'penalty') {
    return `${event.extraRuns} penalty runs awarded${event.penaltyReason ? ` (${event.penaltyReason})` : ''}`;
  }

  let text = `${bowler} to ${striker}: `;
  if (event.extraType === 'wide') {
    const ran = Math.max(0, event.extraRuns - 1);
    text += ran > 0 ? `Wide + ${ran} ran (${totalRunsAdded} extra)` : 'Wide ball';
  } else if (event.extraType === 'noball') {
    const kind = event.noballExtraKind ?? 'none';
    const other = Math.max(0, event.extraRuns - 1);
    if (event.runsOffBat > 0) {
      text += `No-ball + ${event.runsOffBat} off bat${zone}`;
    } else if (other > 0 && kind !== 'none') {
      text += `No-ball + ${other} ${kind === 'bye' ? 'bye' : 'leg-bye'}`;
    } else {
      text += 'No-ball (Free Hit next)';
    }
  } else if (event.extraType === 'bye') {
    text += `${event.extraRuns} bye${event.extraRuns === 1 ? '' : 's'}`;
  } else if (event.extraType === 'legbye') {
    text += `${event.extraRuns} leg-bye${event.extraRuns === 1 ? '' : 's'}`;
  } else if (event.runsOffBat === 0) {
    text += 'Dot ball';
  } else if (event.runsOffBat === 4) {
    text += event.isAllRun ? `4 runs (all run)${zone}` : `FOUR${zone}`;
  } else if (event.runsOffBat === 6) {
    text += event.isAllRun ? `6 runs (all run)${zone}` : `SIX${zone}`;
  } else {
    text += `${event.runsOffBat} run${event.runsOffBat === 1 ? '' : 's'}${zone}`;
  }

  if (event.wicketType !== 'none') {
    text += ` — WICKET! ${dismissed} ${formatDismissalText(event, bowlingTeam)}`;
  }

  return text;
}

/**
 * Validates a proposed delivery against cricket laws and active match state.
 */
export function validateDeliveryEvent(
  event: Pick<
    DeliveryEvent,
    | 'extraType'
    | 'extraRuns'
    | 'runsOffBat'
    | 'wicketType'
    | 'dismissedPlayerId'
    | 'fielderId'
    | 'bowlerId'
    | 'strikerId'
    | 'nonStrikerId'
    | 'noballExtraKind'
  >,
  innings: InningsState
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (innings.isComplete) {
    errors.push(`Innings ${innings.inningsNumber} is already complete (${innings.completionReason?.replace('_', ' ')}).`);
  }

  if (event.runsOffBat < 0 || event.extraRuns < 0) {
    errors.push('Runs cannot be negative.');
  }

  if (event.extraType === 'wide') {
    if (event.runsOffBat > 0) {
      errors.push('Runs off the bat cannot be scored on a Wide delivery.');
    }
    if (event.extraRuns < 1) {
      errors.push('A Wide must award at least 1 extra run.');
    }
  }

  if (event.extraType === 'noball') {
    if (event.extraRuns < 1) {
      errors.push('A No-Ball must award at least 1 penalty run.');
    }
    if (event.runsOffBat > 0 && event.extraRuns > 1) {
      warnings.push('No-Ball has both bat runs and additional extra runs; confirm combined event.');
    }
    if (event.extraRuns > 1 && (!event.noballExtraKind || event.noballExtraKind === 'none')) {
      warnings.push('Additional runs on a No-Ball should be tagged as Bye or Leg-Bye.');
    }
  }

  if ((event.extraType === 'bye' || event.extraType === 'legbye') && event.runsOffBat > 0) {
    errors.push(`Cannot record runs off bat together with ${event.extraType === 'bye' ? 'Byes' : 'Leg-Byes'}.`);
  }

  if (event.extraType === 'penalty' && event.runsOffBat > 0) {
    errors.push('Penalty runs cannot include runs off the bat.');
  }

  // Dismissal rules
  if (event.wicketType !== 'none') {
    const meta = DISMISSAL_META[event.wicketType];
    if (innings.isFreeHit && !meta.allowedOnFreeHit) {
      errors.push(`${meta.label} is not allowed on a Free Hit delivery.`);
    }
    if (event.extraType === 'wide' && !meta.allowedOnWide) {
      errors.push(`${meta.label} cannot occur on a Wide delivery.`);
    }
    if (event.extraType === 'noball' && !meta.allowedOnNoBall) {
      errors.push(`${meta.label} cannot occur on a No-Ball delivery.`);
    }
    if (event.extraType === 'penalty' && meta.consumesLegalBall) {
      warnings.push('Unusual dismissal attached to a penalty-runs event.');
    }
    if (
      event.dismissedPlayerId &&
      !meta.canDismissNonStriker &&
      event.dismissedPlayerId !== event.strikerId
    ) {
      errors.push(`Only the striker can be dismissed via ${meta.label}.`);
    }
    if (event.wicketType === 'caught' && !event.fielderId) {
      warnings.push('Caught dismissal recorded without selecting a fielder.');
    }
    if (event.wicketType === 'stumped' && !event.fielderId) {
      warnings.push('Stumped dismissal recorded without selecting the wicketkeeper.');
    }
  }

  // Bowler eligibility (skip for non-ball-bowled events like retired/timed out/penalty)
  const needsBowlerCheck =
    event.extraType !== 'penalty' &&
    event.wicketType !== 'retired_hurt' &&
    event.wicketType !== 'retired_out' &&
    event.wicketType !== 'timed_out';

  if (needsBowlerCheck) {
    const bowlerStats = innings.bowlers.find((b) => b.playerId === event.bowlerId);
    if (!bowlerStats) {
      errors.push('Selected bowler is not in the bowling team.');
    } else {
      if (
        innings.requiresBowlerChange &&
        innings.lastCompletedBowlerId &&
        event.bowlerId === innings.lastCompletedBowlerId
      ) {
        errors.push(`${bowlerStats.player.shortName} cannot bowl two consecutive overs.`);
      }
      if (bowlerStats.quotaRemainingBalls <= 0) {
        errors.push(
          `${bowlerStats.player.shortName} has reached the max quota (${innings.maxOversPerBowler} overs).`
        );
      }
    }
  }

  if (event.strikerId === event.nonStrikerId) {
    errors.push('Striker and Non-Striker must be different batters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Re-indexes over and ballInOver fields cleanly after timeline edits or deletions.
 */
export function reindexInningsEvents(
  events: DeliveryEvent[],
  rules?: MatchRulesSettings
): DeliveryEvent[] {
  const legalCountByInnings = new Map<number, number>();
  return events.map((ev) => {
    const legalSoFar = legalCountByInnings.get(ev.innings) ?? 0;
    const expectedOver = Math.floor(legalSoFar / 6);
    const expectedBallInOver = (legalSoFar % 6) + 1;
    const isLegal = isLegalDeliveryForEvent(ev.extraType, ev.wicketType, rules);
    if (isLegal) {
      legalCountByInnings.set(ev.innings, legalSoFar + 1);
    }
    if (
      ev.over === expectedOver &&
      ev.ballInOver === expectedBallInOver &&
      ev.isLegalDelivery === isLegal
    ) {
      return ev;
    }
    return Object.freeze({
      ...ev,
      over: expectedOver,
      ballInOver: expectedBallInOver,
      isLegalDelivery: isLegal,
    });
  });
}

function createInitialBatterStats(team: Team): Map<string, BatterStats> {
  const map = new Map<string, BatterStats>();
  team.players.forEach((player, idx) => {
    map.set(player.id, {
      playerId: player.id,
      player,
      battingOrder: idx + 1,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      didBat: false,
      isAtCrease: false,
      isOnStrike: false,
      status: 'yet_to_bat',
      howOut: 'none',
      dismissalText: 'yet to bat',
    });
  });
  return map;
}

function createInitialBowlerStats(
  team: Team,
  maxOversPerBowler: number
): Map<string, BowlerStats> {
  const map = new Map<string, BowlerStats>();
  team.players.forEach((player) => {
    map.set(player.id, {
      playerId: player.id,
      player,
      legalBalls: 0,
      oversDisplay: '0.0',
      maidens: 0,
      runsConceded: 0,
      wickets: 0,
      economy: 0,
      dots: 0,
      wides: 0,
      noballs: 0,
      quotaOvers: maxOversPerBowler,
      quotaRemainingBalls: maxOversPerBowler * 6,
      isCurrentBowler: false,
      canBowlNextOver: true,
      ineligibleReason: null,
    });
  });
  return map;
}

function computeSingleInnings(
  config: MatchConfig,
  inningsNumber: number,
  events: DeliveryEvent[],
  target: number | null,
  isDlsApplied: boolean,
  overrideOversAllowed: number | null
): InningsState {
  const { battingTeam, bowlingTeam, isSuperOver, superOverRound } = getTeamsForInnings(
    config,
    inningsNumber
  );

  const totalOversAllowed = isSuperOver
    ? 1
    : overrideOversAllowed ?? config.totalOvers;
  const totalBallsAllowed = totalOversAllowed * 6;
  const maxWickets = isSuperOver ? 2 : Math.max(1, battingTeam.players.length - 1);
  const maxOversPerBowler = isSuperOver
    ? 1
    : isDlsApplied
      ? Math.min(
          config.maxOversPerBowler,
          totalOversAllowed,
          config.dlsOverride.revisedMaxOversPerBowler ??
            Math.max(1, Math.ceil(totalOversAllowed / 5))
        )
      : config.maxOversPerBowler;

  const rules = getResolvedMatchRules(config);
  const battersMap = createInitialBatterStats(battingTeam);
  const bowlersMap = createInitialBowlerStats(bowlingTeam, maxOversPerBowler);
  const batterTimes = new Map<string, { firstMs: number; lastMs: number }>();

  const extras: ExtrasBreakdown = { wides: 0, noballs: 0, byes: 0, legbyes: 0, penalty: 0, total: 0 };
  const fallOfWickets: FallOfWicket[] = [];
  const partnerships: Partnership[] = [];
  const ballSummaries: ComputedBallSummary[] = [];
  const overs: OverSummary[] = [];
  const validationWarnings: string[] = [];

  // Default opening pair and opening bowler
  let strikerId: string | null = battingTeam.players[0]?.id ?? null;
  let nonStrikerId: string | null = battingTeam.players[1]?.id ?? null;
  let currentBowlerId: string | null =
    [...bowlingTeam.players].reverse().find((p) => p.role === 'bowler' || p.role === 'all_rounder')
      ?.id ?? bowlingTeam.players[bowlingTeam.players.length - 1]?.id ?? null;

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let isFreeHit = false;
  let lastCompletedBowlerId: string | null = null;
  let requiresBowlerChange = false;
  let requiresNewBatter = false;
  let vacatedEnd: 'striker' | 'non_striker' | null = null;

  const markAtCrease = (id: string | null, timestampMs?: number) => {
    if (!id) return;
    const b = battersMap.get(id);
    if (!b) return;
    b.didBat = true;
    if (b.status === 'yet_to_bat' || b.status === 'retired_hurt') {
      b.status = 'not_out';
      b.dismissalText = 'not out';
    }
    if (timestampMs !== undefined && Number.isFinite(timestampMs)) {
      const existingTime = batterTimes.get(id);
      if (!existingTime) {
        batterTimes.set(id, { firstMs: timestampMs, lastMs: timestampMs });
      } else {
        existingTime.firstMs = Math.min(existingTime.firstMs, timestampMs);
        existingTime.lastMs = Math.max(existingTime.lastMs, timestampMs);
      }
    }
  };

  // Pick next unbatted player (or retired hurt player returning if no fresh batters)
  const pickNextBatter = (excludeIds: Set<string>): string | null => {
    const fresh = battingTeam.players.find((p) => {
      if (excludeIds.has(p.id)) return false;
      const st = battersMap.get(p.id);
      return st && st.status === 'yet_to_bat';
    });
    if (fresh) return fresh.id;
    const returning = battingTeam.players.find((p) => {
      if (excludeIds.has(p.id)) return false;
      const st = battersMap.get(p.id);
      return st && st.status === 'retired_hurt';
    });
    return returning?.id ?? null;
  };

  let activePartnership: Partnership | null = null;
  const ensurePartnership = () => {
    if (strikerId && nonStrikerId) {
      const b1 = battersMap.get(strikerId);
      const b2 = battersMap.get(nonStrikerId);
      if (b1 && b2) {
        activePartnership = {
          id: `p_${inningsNumber}_${wickets + 1}_${partnerships.length + 1}`,
          wicketNumber: wickets + 1,
          batter1Id: strikerId,
          batter2Id: nonStrikerId,
          batter1Name: b1.player.shortName,
          batter2Name: b2.player.shortName,
          runs: 0,
          balls: 0,
          batter1Runs: 0,
          batter1Balls: 0,
          batter2Runs: 0,
          batter2Balls: 0,
          isActive: true,
        };
      }
    }
  };

  let currentOverObj: OverSummary | null = null;
  let bowlersInCurrentOver = new Set<string>();
  let hasBowlingBallInOver = false;

  events.forEach((event, idx) => {
    const ballWarnings: string[] = [];
    const sequenceNumber = idx + 1;

    // Respect explicit striker/nonStriker/bowler recorded on the immutable event
    if (event.strikerId && battersMap.has(event.strikerId)) {
      strikerId = event.strikerId;
    }
    if (event.nonStrikerId && battersMap.has(event.nonStrikerId)) {
      nonStrikerId = event.nonStrikerId;
    }

    const isNonBowlerEvent =
      event.extraType === 'penalty' ||
      event.wicketType === 'retired_hurt' ||
      event.wicketType === 'retired_out' ||
      event.wicketType === 'timed_out';

    if (!isNonBowlerEvent && event.bowlerId && bowlersMap.has(event.bowlerId)) {
      // Check consecutive-over warning
      if (requiresBowlerChange && lastCompletedBowlerId === event.bowlerId) {
        const bName = bowlersMap.get(event.bowlerId)?.player.shortName ?? event.bowlerId;
        ballWarnings.push(`${bName} bowled consecutive overs.`);
      }
      currentBowlerId = event.bowlerId;
      requiresBowlerChange = false;
    }

    const parsedTs = Date.parse(event.timestamp);
    const eventTsMs = Number.isFinite(parsedTs) ? parsedTs : undefined;
    markAtCrease(strikerId, eventTsMs);
    markAtCrease(nonStrikerId, eventTsMs);
    if (strikerId && strikerId === nonStrikerId) {
      ballWarnings.push('Striker and non-striker resolved to the same batter.');
    }
    if (!activePartnership && strikerId && nonStrikerId) {
      ensurePartnership();
    }

    const overNumber = Math.floor(legalBalls / 6);
    const isFinalOver = overNumber + 1 >= totalOversAllowed;
    if (!currentOverObj || currentOverObj.overNumber !== overNumber) {
      const bowlerName = bowlersMap.get(currentBowlerId ?? '')?.player.shortName ?? 'Bowler';
      const pp = getActivePowerplay(config.powerplays, overNumber, isSuperOver);
      bowlersInCurrentOver = new Set<string>();
      hasBowlingBallInOver = false;
      currentOverObj = {
        overNumber,
        displayOver: overNumber + 1,
        bowlerId: currentBowlerId ?? '',
        bowlerName,
        balls: [],
        legalBallsBowled: 0,
        runsInOver: 0,
        bowlerRunsInOver: 0,
        wicketsInOver: 0,
        isMaiden: false,
        isComplete: false,
        teamScoreAtEnd: runs,
        teamWicketsAtEnd: wickets,
        cumulativeWickets: wickets,
        cumulativeLegalBalls: legalBalls,
        runRateAtEnd: legalBalls > 0 ? round2((runs / legalBalls) * 6) : 0,
        requiredRunRateAtEnd: null,
        powerplayLabel: pp?.label ?? null,
      };
      overs.push(currentOverObj);
    }

    if (!isNonBowlerEvent && currentBowlerId) {
      bowlersInCurrentOver.add(currentBowlerId);
      if (!hasBowlingBallInOver) {
        hasBowlingBallInOver = true;
        currentOverObj.bowlerId = currentBowlerId;
        currentOverObj.bowlerName =
          bowlersMap.get(currentBowlerId)?.player.shortName ?? currentOverObj.bowlerName;
      }
    }

    const wasFreeHit = isFreeHit;
    const isLegal = isLegalDeliveryForEvent(event.extraType, event.wicketType, config.rules);

    // Compute runs
    const runsOffBat = Math.max(0, event.runsOffBat);
    const extraRuns = Math.max(0, event.extraRuns);
    const totalRunsAdded = runsOffBat + extraRuns;
    let bowlerRunsCharged = 0;

    if (event.extraType === 'none') {
      bowlerRunsCharged = runsOffBat;
    } else if (event.extraType === 'wide') {
      extras.wides += extraRuns;
      extras.total += extraRuns;
      bowlerRunsCharged = extraRuns;
    } else if (event.extraType === 'noball') {
      const nbBase = isFinalOver ? rules.noballFinalOverValue : rules.noballValue;
      const nbPenalty = Math.min(nbBase, extraRuns);
      const secondary = Math.max(0, extraRuns - nbPenalty);
      extras.noballs += nbPenalty;
      if (secondary > 0) {
        if (event.noballExtraKind === 'legbye') {
          extras.legbyes += secondary;
        } else {
          extras.byes += secondary;
        }
      }
      extras.total += extraRuns;
      // Only the NB penalty + runs off bat are charged to bowler
      bowlerRunsCharged = nbPenalty + runsOffBat;
    } else if (event.extraType === 'bye') {
      extras.byes += extraRuns;
      extras.total += extraRuns;
      bowlerRunsCharged = 0;
    } else if (event.extraType === 'legbye') {
      extras.legbyes += extraRuns;
      extras.total += extraRuns;
      bowlerRunsCharged = 0;
    } else if (event.extraType === 'penalty') {
      extras.penalty += extraRuns;
      extras.total += extraRuns;
      bowlerRunsCharged = 0;
    }

    // Update team totals
    runs += totalRunsAdded;

    // Update batter stats
    const strikerStats = strikerId ? battersMap.get(strikerId) : undefined;
    const countsAsBallFaced =
      !isNonBowlerEvent && event.extraType !== 'wide';

    if (strikerStats) {
      if (countsAsBallFaced) {
        strikerStats.balls += 1;
      }
      if (runsOffBat > 0) {
        strikerStats.runs += runsOffBat;
        if (runsOffBat === 4 && !event.isAllRun) strikerStats.fours += 1;
        if (runsOffBat === 6 && !event.isAllRun) strikerStats.sixes += 1;
      }
    }

    // Update partnership stats
    if (activePartnership && !isNonBowlerEvent) {
      activePartnership.runs += totalRunsAdded;
      if (isLegal) {
        activePartnership.balls += 1;
      }
      if (event.strikerId === activePartnership.batter1Id) {
        activePartnership.batter1Runs += runsOffBat;
        if (countsAsBallFaced) activePartnership.batter1Balls += 1;
      } else if (event.strikerId === activePartnership.batter2Id) {
        activePartnership.batter2Runs += runsOffBat;
        if (countsAsBallFaced) activePartnership.batter2Balls += 1;
      }
    }

    // Update bowler stats
    const bowlerStats = currentBowlerId ? bowlersMap.get(currentBowlerId) : undefined;
    if (bowlerStats && !isNonBowlerEvent) {
      bowlerStats.runsConceded += bowlerRunsCharged;
      if (event.extraType === 'wide') {
        bowlerStats.wides += 1;
      } else if (event.extraType === 'noball') {
        bowlerStats.noballs += 1;
      }
      if (isLegal) {
        bowlerStats.legalBalls += 1;
        if (bowlerStats.legalBalls > maxOversPerBowler * 6) {
          ballWarnings.push(
            `${bowlerStats.player.shortName} exceeded max bowler quota (${maxOversPerBowler} ov).`
          );
        }
        if (bowlerRunsCharged === 0) {
          bowlerStats.dots += 1;
        }
      }
    }

    // Advance legal balls
    if (isLegal) {
      legalBalls += 1;
      currentOverObj.legalBallsBowled += 1;
    }

    currentOverObj.runsInOver += totalRunsAdded;
    currentOverObj.bowlerRunsInOver += bowlerRunsCharged;

    // Free Hit tracking
    let triggeredFreeHit = false;
    if (event.extraType === 'noball') {
      isFreeHit = true;
      triggeredFreeHit = true;
    } else if (isLegal && wasFreeHit) {
      isFreeHit = false;
    }

    // Handle dismissals (all 10 types)
    let isTeamWicket = false;
    let dismissedIdForSwap: string | null = null;
    if (event.wicketType !== 'none') {
      const meta = DISMISSAL_META[event.wicketType];

      if (wasFreeHit && !meta.allowedOnFreeHit) {
        ballWarnings.push(`${meta.label} recorded on a Free Hit (illegal under cricket laws).`);
      }
      if (event.extraType === 'wide' && !meta.allowedOnWide) {
        ballWarnings.push(`${meta.label} cannot occur on a Wide delivery.`);
      }
      if (event.extraType === 'noball' && !meta.allowedOnNoBall) {
        ballWarnings.push(`${meta.label} cannot occur on a No-Ball delivery.`);
      }

      dismissedIdForSwap = event.dismissedPlayerId ?? strikerId;
      const dismissedStats = dismissedIdForSwap ? battersMap.get(dismissedIdForSwap) : undefined;
      if (dismissedStats && dismissedStats.status === 'out') {
        ballWarnings.push(
          `${dismissedStats.player.shortName} was already dismissed earlier in this innings.`
        );
      }
      const dismissalText = formatDismissalText(event, bowlingTeam);

      if (event.wicketType === 'retired_hurt') {
        if (dismissedStats) {
          dismissedStats.status = 'retired_hurt';
          dismissedStats.howOut = 'retired_hurt';
          dismissedStats.dismissalText = 'retd hurt';
        }
      } else if (meta.countsAsTeamWicket) {
        isTeamWicket = true;
        wickets += 1;
        currentOverObj.wicketsInOver += 1;
        if (dismissedStats) {
          dismissedStats.status = 'out';
          dismissedStats.howOut = event.wicketType;
          dismissedStats.dismissalText = dismissalText;
        }
        if (bowlerStats && meta.creditedToBowler) {
          bowlerStats.wickets += 1;
        }
        fallOfWickets.push({
          wicketNumber: wickets,
          score: runs,
          oversDisplay: formatOvers(legalBalls),
          dismissedPlayerId: dismissedIdForSwap ?? '',
          dismissedPlayerName: dismissedStats?.player.shortName ?? 'Batter',
          dismissalText,
          bowlerId: meta.creditedToBowler ? currentBowlerId : null,
          eventId: event.eventId,
        });
      }

      // Close active partnership on any wicket or retired hurt
      if (activePartnership) {
        activePartnership.isActive = false;
        partnerships.push(activePartnership);
        activePartnership = null;
      }
    }

    // Strike rotation logic (pre-end-of-over)
    let runsRan = 0;
    if (event.extraType === 'none') {
      runsRan = runsOffBat;
    } else if (event.extraType === 'wide') {
      const wdBase = isFinalOver ? rules.wideFinalOverValue : rules.wideValue;
      runsRan = Math.max(0, extraRuns - wdBase);
    } else if (event.extraType === 'noball') {
      const nbBase = isFinalOver ? rules.noballFinalOverValue : rules.noballValue;
      runsRan = runsOffBat + Math.max(0, extraRuns - nbBase);
    } else if (event.extraType === 'bye' || event.extraType === 'legbye') {
      runsRan = extraRuns;
    }

    const oddRunsSwap = runsRan % 2 === 1;
    const isOverComplete = isLegal && legalBalls % 6 === 0;

    if (event.wicketType === 'none') {
      if (oddRunsSwap && strikerId && nonStrikerId) {
        const tmp = strikerId;
        strikerId = nonStrikerId;
        nonStrikerId = tmp;
      }
    } else {
      // Dismissal strike-crossing & replacement
      const wkt = event.wicketType;
      const oldStriker = strikerId;
      const oldNonStriker = nonStrikerId;
      const crossed = Boolean(event.crossingsCompleted);

      let nextStriker: string | null = oldStriker;
      let nextNonStriker: string | null = oldNonStriker;
      let endVacated: 'striker' | 'non_striker' =
        dismissedIdForSwap === oldNonStriker ? 'non_striker' : 'striker';

      if (wkt === 'caught') {
        if (config.catchRuleVersion === 'modern_2022') {
          // MCC Laws 2022: incoming batter always comes to striker's end (unless end of over flips later)
          endVacated = 'striker';
          nextStriker = null;
          nextNonStriker = oldNonStriker;
        } else {
          // Pre-2022: crossing applies
          if (crossed) {
            nextStriker = oldNonStriker;
            nextNonStriker = null;
            endVacated = 'non_striker';
          } else {
            nextStriker = null;
            nextNonStriker = oldNonStriker;
            endVacated = 'striker';
          }
        }
      } else if (wkt === 'run_out' || wkt === 'obstructing_field') {
        // Apply crossing first, then vacate the dismissed player's new end
        const posStriker = crossed ? oldNonStriker : oldStriker;
        const posNonStriker = crossed ? oldStriker : oldNonStriker;
        if (dismissedIdForSwap === posStriker) {
          nextStriker = null;
          nextNonStriker = posNonStriker;
          endVacated = 'striker';
        } else {
          nextStriker = posStriker;
          nextNonStriker = null;
          endVacated = 'non_striker';
        }
      } else {
        // Bowled, LBW, Stumped, Hit Wicket, Retired Hurt/Out, Timed Out
        if (dismissedIdForSwap === oldNonStriker) {
          nextStriker = oldStriker;
          nextNonStriker = null;
          endVacated = 'non_striker';
        } else {
          nextStriker = null;
          nextNonStriker = oldNonStriker;
          endVacated = 'striker';
        }
      }

      // Check if innings ended on this dismissal
      const inningsFinishedNow =
        wickets >= maxWickets ||
        (target !== null && runs >= target) ||
        legalBalls >= totalBallsAllowed;

      if (!inningsFinishedNow) {
        const exclude = new Set<string>();
        if (nextStriker) exclude.add(nextStriker);
        if (nextNonStriker) exclude.add(nextNonStriker);
        if (dismissedIdForSwap) exclude.add(dismissedIdForSwap);

        let chosenIncoming: string | null = null;
        if (
          event.incomingBatterId &&
          battersMap.has(event.incomingBatterId) &&
          !exclude.has(event.incomingBatterId)
        ) {
          const st = battersMap.get(event.incomingBatterId)!;
          if (st.status === 'yet_to_bat' || st.status === 'retired_hurt') {
            chosenIncoming = event.incomingBatterId;
          }
        }
        if (!chosenIncoming) {
          chosenIncoming = pickNextBatter(exclude);
        }

        if (endVacated === 'striker') {
          nextStriker = chosenIncoming;
          vacatedEnd = chosenIncoming ? null : 'striker';
        } else {
          nextNonStriker = chosenIncoming;
          vacatedEnd = chosenIncoming ? null : 'non_striker';
        }
        requiresNewBatter = !chosenIncoming;
      }

      strikerId = nextStriker;
      nonStrikerId = nextNonStriker;
      if (strikerId) markAtCrease(strikerId);
      if (nonStrikerId) markAtCrease(nonStrikerId);
      if (strikerId && nonStrikerId && !inningsFinishedNow) {
        ensurePartnership();
      }
    }

    // Over completion logic
    if (isOverComplete) {
      currentOverObj.isComplete = true;
      currentOverObj.isMaiden =
        currentOverObj.bowlerRunsInOver === 0 &&
        currentOverObj.legalBallsBowled === 6 &&
        bowlersInCurrentOver.size === 1;
      if (currentOverObj.isMaiden && bowlerStats) {
        bowlerStats.maidens += 1;
      }
      lastCompletedBowlerId = currentBowlerId;

      // Swap ends at end of over
      const tmp = strikerId;
      strikerId = nonStrikerId;
      nonStrikerId = tmp;

      // Bowler must change for the next over if innings is not finished
      if (
        legalBalls < totalBallsAllowed &&
        wickets < maxWickets &&
        !(target !== null && runs >= target)
      ) {
        requiresBowlerChange = true;
        if (event.nextBowlerId && bowlersMap.has(event.nextBowlerId) && event.nextBowlerId !== lastCompletedBowlerId) {
          currentBowlerId = event.nextBowlerId;
          requiresBowlerChange = false;
        }
      }
    }

    currentOverObj.teamScoreAtEnd = runs;
    currentOverObj.teamWicketsAtEnd = wickets;
    currentOverObj.cumulativeWickets = wickets;
    currentOverObj.cumulativeLegalBalls = legalBalls;
    currentOverObj.runRateAtEnd = legalBalls > 0 ? round2((runs / legalBalls) * 6) : 0;
    const remAtBall = Math.max(0, totalBallsAllowed - legalBalls);
    const neededAtBall = target !== null ? Math.max(0, target - runs) : null;
    currentOverObj.requiredRunRateAtEnd =
      target !== null && remAtBall > 0 && neededAtBall !== null
        ? round2((neededAtBall / remAtBall) * 6)
        : target !== null && neededAtBall === 0
          ? 0
          : null;

    const overLabel = `${event.over}.${event.ballInOver}`;
    const summary: ComputedBallSummary = {
      event,
      sequenceNumber,
      code: formatBallCode(event),
      overLabel,
      totalRunsAdded,
      bowlerRunsCharged,
      teamScoreAfter: runs,
      teamWicketsAfter: wickets,
      wasFreeHit,
      triggeredFreeHit,
      isBoundary: !event.isAllRun && (runsOffBat === 4 || runsOffBat === 6),
      isWicket: isTeamWicket,
      isExtra: event.extraType !== 'none',
      commentary: buildCommentary(event, battingTeam, bowlingTeam, totalRunsAdded),
      warnings: ballWarnings,
    };

    if (ballWarnings.length > 0) {
      ballWarnings.forEach((w) => validationWarnings.push(`#${sequenceNumber} (${overLabel}): ${w}`));
    }
    currentOverObj.balls.push(summary);
    ballSummaries.push(summary);
  });

  // Finalize completion status
  const manualEnd = config.endedInnings?.[inningsNumber];
  let completionReason: InningsState['completionReason'] = null;
  if (target !== null && runs >= target) {
    completionReason = 'target_reached';
  } else if (wickets >= maxWickets) {
    completionReason = 'all_out';
  } else if (legalBalls >= totalBallsAllowed) {
    completionReason = 'overs_complete';
  } else if (manualEnd) {
    completionReason = manualEnd.reason;
  } else if (config.matchEndOverride) {
    completionReason = config.matchEndOverride.status === 'no_result' ? 'abandoned' : 'declared';
  }
  const isComplete = completionReason !== null;

  // Finalize batter stats
  const batters: BatterStats[] = [];
  battersMap.forEach((b) => {
    const isAtCrease = !isComplete && (b.playerId === strikerId || b.playerId === nonStrikerId);
    const isOnStrike = !isComplete && b.playerId === strikerId;
    const tSpan = batterTimes.get(b.playerId);
    const minutes =
      b.didBat && tSpan
        ? Math.max(1, Math.round((tSpan.lastMs - tSpan.firstMs) / 60000))
        : undefined;
    batters.push({
      ...b,
      minutes,
      strikeRate: b.balls > 0 ? round2((b.runs / b.balls) * 100) : 0,
      isAtCrease,
      isOnStrike,
    });
  });

  // Finalize bowler stats
  const bowlers: BowlerStats[] = [];
  bowlersMap.forEach((bw) => {
    const quotaBalls = maxOversPerBowler * 6;
    const quotaRemainingBalls = Math.max(0, quotaBalls - bw.legalBalls);
    let ineligibleReason: string | null = null;
    if (quotaRemainingBalls <= 0) {
      ineligibleReason = `Max quota (${maxOversPerBowler} ov) reached`;
    } else if (requiresBowlerChange && lastCompletedBowlerId === bw.playerId) {
      ineligibleReason = 'Bowled previous over';
    }
    bowlers.push({
      ...bw,
      oversDisplay: formatOvers(bw.legalBalls),
      economy: bw.legalBalls > 0 ? round2((bw.runsConceded / bw.legalBalls) * 6) : 0,
      quotaRemainingBalls,
      isCurrentBowler: bw.playerId === currentBowlerId,
      canBowlNextOver: ineligibleReason === null,
      ineligibleReason,
    });
  });

  const eligibleBowlers = bowlers.filter((bw) => bw.canBowlNextOver);
  const remainingBalls = Math.max(0, totalBallsAllowed - legalBalls);
  const currentRunRate = legalBalls > 0 ? round2((runs / legalBalls) * 6) : 0;
  const runsNeeded = target !== null ? Math.max(0, target - runs) : null;
  const requiredRunRate =
    target !== null && remainingBalls > 0 && runsNeeded !== null
      ? round2((runsNeeded / remainingBalls) * 6)
      : target !== null && runsNeeded === 0
        ? 0
        : null;

  const availableBatters = battingTeam.players.filter((p) => {
    const st = battersMap.get(p.id);
    if (!st) return false;
    if (p.id === strikerId || p.id === nonStrikerId) return false;
    return st.status === 'yet_to_bat' || st.status === 'retired_hurt';
  });

  const nextOver = Math.floor(legalBalls / 6);
  const nextBallInOver = (legalBalls % 6) + 1;
  const activePowerplay = getActivePowerplay(config.powerplays, nextOver, isSuperOver);

  // Combine completed + active partnerships for display
  const allPartnerships = activePartnership
    ? [...partnerships, activePartnership]
    : [...partnerships];

  return {
    inningsNumber,
    isSuperOver,
    superOverRound,
    battingTeam,
    bowlingTeam,
    totalOversAllowed,
    totalBallsAllowed,
    maxWickets,
    maxOversPerBowler,
    runs,
    wickets,
    legalBalls,
    remainingBalls,
    oversDisplay: formatOvers(legalBalls),
    currentRunRate,
    target,
    runsNeeded,
    requiredRunRate,
    isDlsApplied,
    extras,
    batters,
    bowlers,
    fallOfWickets,
    partnerships: allPartnerships,
    activePartnership,
    overs,
    ballSummaries,
    strikerId,
    nonStrikerId,
    currentBowlerId,
    lastCompletedBowlerId,
    isFreeHit: !isComplete && isFreeHit,
    activePowerplay,
    isComplete,
    completionReason,
    requiresBowlerChange: !isComplete && requiresBowlerChange,
    requiresNewBatter: !isComplete && requiresNewBatter,
    vacatedEnd: !isComplete ? vacatedEnd : null,
    nextOver,
    nextBallInOver,
    availableBatters,
    eligibleBowlers,
    validationWarnings,
  };
}

/**
 * Pure event-sourced projection function.
 * Replays the entire immutable DeliveryEvent log from scratch to derive exact match state.
 */
export function computeMatchState(
  config: MatchConfig,
  events: readonly DeliveryEvent[],
  forcedActiveInnings?: number
): ComputedMatchState {
  const byInnings = new Map<number, DeliveryEvent[]>();
  events.forEach((ev) => {
    const arr = byInnings.get(ev.innings) ?? [];
    arr.push(ev);
    byInnings.set(ev.innings, arr);
  });

  const inningsNumbersSet = new Set<number>([1]);
  byInnings.forEach((_v, k) => inningsNumbersSet.add(k));
  if (forcedActiveInnings) {
    inningsNumbersSet.add(forcedActiveInnings);
  }
  const inningsOrder = Array.from(inningsNumbersSet).sort((a, b) => a - b);

  const inningsMap: Record<number, InningsState> = {};

  for (const innNum of inningsOrder) {
    const innEvents = byInnings.get(innNum) ?? [];
    let target: number | null = null;
    let isDlsApplied = false;
    let overrideOversAllowed: number | null = null;

    if (innNum === 2) {
      const inn1 = inningsMap[1];
      if (config.dlsOverride.enabled) {
        target = config.dlsOverride.targetRuns ?? config.dlsOverride.revisedTarget;
        overrideOversAllowed = config.dlsOverride.revisedOvers;
        isDlsApplied = true;
      } else if (inn1) {
        target = inn1.runs + 1;
      }
    } else if (innNum >= 4 && innNum % 2 === 0) {
      const prevInn = inningsMap[innNum - 1];
      if (prevInn) {
        target = prevInn.runs + 1;
      }
    }

    inningsMap[innNum] = computeSingleInnings(
      config,
      innNum,
      innEvents,
      target,
      isDlsApplied,
      overrideOversAllowed
    );
  }

  const maxInningsPlayed = inningsOrder[inningsOrder.length - 1] ?? 1;
  const activeInningsNumber =
    forcedActiveInnings && inningsMap[forcedActiveInnings]
      ? forcedActiveInnings
      : maxInningsPlayed;
  const activeInnings = inningsMap[activeInningsNumber];

  // Determine overall match status & result
  let status: MatchStatus = 'in_progress';
  let winnerTeamId: string | null = null;
  let winnerTeamName: string | null = null;
  let resultText = '';
  let canStartSecondInnings = false;
  let canStartSuperOver = false;
  let canSplitTiePoints = false;

  const inn1 = inningsMap[1];
  const inn2 = inningsMap[2];

  const rules = getResolvedMatchRules(config);
  const superOverAllowed = rules.superOverEnabled;

  if (config.matchEndOverride) {
    const ovr = config.matchEndOverride;
    if (ovr.status === 'no_result') {
      status = 'no_result';
      resultText = ovr.reasonText?.trim() || 'Match abandoned · No Result (points split)';
    } else if (ovr.status === 'tied') {
      status = 'tied';
      const split = config.tieResolution === 'split_points';
      canStartSuperOver = superOverAllowed && !split;
      canSplitTiePoints = !split;
      resultText = split
        ? 'Match tied · Points split (1 pt each)'
        : ovr.reasonText?.trim() ||
          (superOverAllowed ? 'Match tied · Super Over available' : 'Match tied');
    } else {
      status = 'completed';
      winnerTeamId = ovr.winnerTeamId ?? null;
      const winTeam =
        winnerTeamId === config.teamA.id
          ? config.teamA
          : winnerTeamId === config.teamB.id
            ? config.teamB
            : null;
      winnerTeamName = winTeam?.name ?? null;
      resultText =
        ovr.reasonText?.trim() ||
        (winTeam ? `${winTeam.name} awarded match` : 'Match finished');
    }
  } else if (maxInningsPlayed === 1) {
    if (inn1.isComplete) {
      status = 'innings_break';
      canStartSecondInnings = true;
      const reasonSuffix =
        inn1.completionReason === 'declared'
          ? ' · Declared'
          : inn1.completionReason === 'forfeited'
            ? ' · Forfeited'
            : inn1.completionReason === 'abandoned'
              ? ' · Closed Early'
              : '';
      resultText = `Innings break${reasonSuffix} · ${inn1.battingTeam.shortCode} ${inn1.runs}/${inn1.wickets} (${inn1.oversDisplay} ov)`;
    } else {
      status = 'in_progress';
      resultText = `${inn1.battingTeam.shortCode} batting · 1st innings`;
    }
  } else if (maxInningsPlayed === 2) {
    if (!inn2.isComplete) {
      status = 'in_progress';
      const needed = inn2.runsNeeded ?? 0;
      resultText = `${inn2.battingTeam.shortCode} need ${needed} run${needed === 1 ? '' : 's'} from ${inn2.remainingBalls} ball${inn2.remainingBalls === 1 ? '' : 's'}`;
    } else {
      const target = inn2.target ?? inn1.runs + 1;
      if (inn2.runs >= target) {
        status = 'completed';
        winnerTeamId = inn2.battingTeam.id;
        winnerTeamName = inn2.battingTeam.name;
        const wktsLeft = Math.max(0, inn2.maxWickets - inn2.wickets);
        resultText = `${inn2.battingTeam.name} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}${inn2.isDlsApplied ? ' (DLS)' : ''}`;
      } else if (inn2.runs === target - 1) {
        status = 'tied';
        const split = config.tieResolution === 'split_points';
        canStartSuperOver = superOverAllowed && !split;
        canSplitTiePoints = !split;
        resultText = split
          ? `Match tied${inn2.isDlsApplied ? ' (DLS)' : ''} · Points split (1 pt each)`
          : `Match tied${inn2.isDlsApplied ? ' (DLS)' : ''} · ${superOverAllowed ? 'Super Over available' : 'Split points'}`;
      } else {
        status = 'completed';
        winnerTeamId = inn1.battingTeam.id;
        winnerTeamName = inn1.battingTeam.name;
        const margin = target - 1 - inn2.runs;
        resultText = `${inn1.battingTeam.name} won by ${margin} run${margin === 1 ? '' : 's'}${inn2.isDlsApplied ? ' (DLS)' : ''}`;
      }
    }
  } else {
    // Super Over innings (3/4, 5/6, ...)
    const latest = inningsMap[maxInningsPlayed];
    const isFirstHalf = maxInningsPlayed % 2 === 1;
    if (isFirstHalf) {
      if (latest.isComplete) {
        status = 'super_over_break';
        resultText = `Super Over ${latest.superOverRound} break · Target ${latest.runs + 1}`;
      } else {
        status = 'in_progress';
        resultText = `Super Over ${latest.superOverRound} · ${latest.battingTeam.shortCode} batting`;
      }
    } else {
      const firstSO = inningsMap[maxInningsPlayed - 1];
      if (!latest.isComplete) {
        status = 'in_progress';
        resultText = `Super Over ${latest.superOverRound} · ${latest.battingTeam.shortCode} need ${latest.runsNeeded ?? 0} from ${latest.remainingBalls} balls`;
      } else if (latest.runs >= (latest.target ?? firstSO.runs + 1)) {
        status = 'completed';
        winnerTeamId = latest.battingTeam.id;
        winnerTeamName = latest.battingTeam.name;
        resultText = `${latest.battingTeam.name} won in Super Over ${latest.superOverRound}`;
      } else if (latest.runs === firstSO.runs) {
        status = 'tied';
        const split = config.tieResolution === 'split_points';
        canStartSuperOver = superOverAllowed && !split;
        canSplitTiePoints = !split;
        resultText = split
          ? `Super Over ${latest.superOverRound} tied · Points split`
          : `Super Over ${latest.superOverRound} tied · ${superOverAllowed ? 'Start next Super Over' : 'Split points'}`;
      } else {
        status = 'completed';
        winnerTeamId = firstSO.battingTeam.id;
        winnerTeamName = firstSO.battingTeam.name;
        resultText = `${firstSO.battingTeam.name} won in Super Over ${latest.superOverRound}`;
      }
    }
  }

  const allWarnings: { eventId: string; sequenceNumber: number; message: string }[] = [];
  inningsOrder.forEach((innNum) => {
    inningsMap[innNum].ballSummaries.forEach((bs) => {
      bs.warnings.forEach((w) => {
        allWarnings.push({
          eventId: bs.event.eventId,
          sequenceNumber: bs.sequenceNumber,
          message: `Inn ${innNum} ${bs.overLabel}: ${w}`,
        });
      });
    });
  });

  return {
    config,
    inningsMap,
    inningsOrder,
    activeInningsNumber,
    activeInnings,
    status,
    winnerTeamId,
    winnerTeamName,
    resultText,
    totalEvents: events.length,
    allWarnings,
    canStartSecondInnings,
    canStartSuperOver,
    canSplitTiePoints,
  };
}

/**
 * Computes the exact InningsState right before `insertAtInningsIndex` in `inningsNumber`.
 * Used by Insert Ball & Edit Ball flows to determine exact striker, non-striker,
 * bowler, free-hit, and over.ball slot at any point in the timeline.
 */
export function getInningsStateAtIndex(
  config: MatchConfig,
  events: readonly DeliveryEvent[],
  inningsNumber: number,
  insertAtInningsIndex: number
): InningsState {
  const truncated: DeliveryEvent[] = [];
  let innSeen = 0;
  for (const ev of events) {
    if (ev.innings === inningsNumber) {
      if (innSeen < insertAtInningsIndex) {
        truncated.push(ev);
      }
      innSeen += 1;
    } else if (ev.innings < inningsNumber) {
      truncated.push(ev);
    }
  }
  const computed = computeMatchState(config, truncated, inningsNumber);
  return computed.inningsMap[inningsNumber];
}
