import { ComputedBallSummary, ComputedMatchState, InningsState } from '../engine/types';
import { AICommentaryItem, PostMatchEditorial } from './offlineStorage';

export interface KeyMomentCheck {
  isKeyMoment: boolean;
  reason: 'wicket' | 'boundary' | 'milestone' | 'final_over' | 'free_hit' | 'standard';
  milestoneNote: string | null;
}

export class OfflineAIError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OfflineAIError';
  }
}

export function isDeviceOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

async function postJsonSafe(url: string, payload: unknown): Promise<Response> {
  if (isDeviceOffline()) {
    throw new OfflineAIError(
      'Offline mode — AI features pause without internet. Your match data is safely saved on this device.'
    );
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (isDeviceOffline()) {
      throw new OfflineAIError(
        'Offline mode — AI features pause without internet. Your match data is safely saved on this device.'
      );
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new OfflineAIError(
        'Network timeout reaching AI service. Scoring continues locally.'
      );
    }
    throw new OfflineAIError(
      'Unable to reach AI service right now. Scoring continues locally.'
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Determines whether a delivery is a high-leverage broadcast commentary moment
 * (boundaries, wickets, 50/100 batter milestones, 3W/5W bowling milestones,
 * final overs / tight chase pressure, or Free Hit).
 */
export function detectKeyBroadcastMoment(
  match: ComputedMatchState,
  ball: ComputedBallSummary
): KeyMomentCheck {
  const inn = match.inningsMap[ball.event.innings] ?? match.activeInnings;
  const ev = ball.event;

  if (ball.isWicket) {
    // Check if bowler reached 3W or 5W
    const bowler = inn.bowlers.find((b) => b.playerId === ev.bowlerId);
    const milestoneNote =
      bowler && (bowler.wickets === 3 || bowler.wickets === 5)
        ? `${bowler.player.name} reaches ${bowler.wickets} wickets (${bowler.oversDisplay}-${bowler.maidens}-${bowler.runsConceded}-${bowler.wickets})`
        : null;
    return { isKeyMoment: true, reason: 'wicket', milestoneNote };
  }

  // Check batter 50 / 100 / 150 milestone crossed on this ball
  const striker = inn.batters.find((b) => b.playerId === ev.strikerId);
  if (striker && ev.runsOffBat > 0) {
    const prevRuns = striker.runs - ev.runsOffBat;
    for (const mark of [50, 100, 150]) {
      if (prevRuns < mark && striker.runs >= mark) {
        return {
          isKeyMoment: true,
          reason: 'milestone',
          milestoneNote: `${striker.player.name} reaches ${mark} (${striker.runs} off ${striker.balls} balls)!`,
        };
      }
    }
  }

  if (ball.isBoundary) {
    return { isKeyMoment: true, reason: 'boundary', milestoneNote: null };
  }

  // Final over / tight chase pressure
  const isFinalOver = ev.over >= inn.totalOversAllowed - 1;
  const isTightChase =
    inn.inningsNumber >= 2 &&
    inn.remainingBalls <= 12 &&
    inn.runsNeeded !== null &&
    inn.runsNeeded > 0 &&
    inn.runsNeeded <= 28;
  if (isFinalOver || isTightChase) {
    return { isKeyMoment: true, reason: 'final_over', milestoneNote: null };
  }

  if (ball.wasFreeHit) {
    return { isKeyMoment: true, reason: 'free_hit', milestoneNote: null };
  }

  return { isKeyMoment: false, reason: 'standard', milestoneNote: null };
}

export async function requestLiveCommentary(
  match: ComputedMatchState,
  ball: ComputedBallSummary,
  moment: KeyMomentCheck
): Promise<AICommentaryItem> {
  const inn = match.inningsMap[ball.event.innings] ?? match.activeInnings;
  const ev = ball.event;
  const striker = inn.batters.find((b) => b.playerId === ev.strikerId);
  const nonStriker = inn.batters.find((b) => b.playerId === ev.nonStrikerId);
  const bowler = inn.bowlers.find((b) => b.playerId === ev.bowlerId);
  const dismissed = ev.dismissedPlayerId
    ? inn.batters.find((b) => b.playerId === ev.dismissedPlayerId)
    : null;
  const fielder = ev.fielderId
    ? inn.bowlingTeam.players.find((p) => p.id === ev.fielderId)
    : null;

  const currentOverBalls =
    inn.overs[ev.over]?.balls.map((b) => b.code) ?? [ball.code];

  const payload = {
    matchTitle: match.config.title,
    format: match.config.format,
    inningsNumber: inn.inningsNumber,
    battingTeam: inn.battingTeam.name,
    bowlingTeam: inn.bowlingTeam.name,
    score: ball.teamScoreAfter,
    wickets: ball.teamWicketsAfter,
    overs: inn.oversDisplay,
    totalOversAllowed: inn.totalOversAllowed,
    target: inn.target,
    runsNeeded: inn.runsNeeded,
    remainingBalls: inn.remainingBalls,
    striker: striker
      ? {
          name: striker.player.name,
          runs: striker.runs,
          balls: striker.balls,
          fours: striker.fours,
          sixes: striker.sixes,
        }
      : null,
    nonStriker: nonStriker
      ? {
          name: nonStriker.player.name,
          runs: nonStriker.runs,
          balls: nonStriker.balls,
        }
      : null,
    bowler: bowler
      ? {
          name: bowler.player.name,
          overs: bowler.oversDisplay,
          runs: bowler.runsConceded,
          wickets: bowler.wickets,
          economy: bowler.economy,
        }
      : null,
    ballSummary: {
      overLabel: ball.overLabel,
      code: ball.code,
      runsOffBat: ev.runsOffBat,
      extraType: ev.extraType,
      extraRuns: ev.extraRuns,
      wicketType: ev.wicketType,
      dismissedName: dismissed?.player.name ?? null,
      fielderName: fielder?.name ?? null,
      shotZone: ev.shotZone,
      wasFreeHit: ball.wasFreeHit,
      commentaryTag: moment.reason,
    },
    milestoneNote: moment.milestoneNote,
    recentOverCodes: currentOverBalls,
  };

  const response = await postJsonSafe('/api/ai/commentary', payload);

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || `Commentary request failed (${response.status})`);
  }

  return {
    id: `comm_${ev.eventId}_${Date.now().toString(36)}`,
    eventId: ev.eventId,
    inningsNumber: inn.inningsNumber,
    overLabel: ball.overLabel,
    ballCode: ball.code,
    headline: String(data.headline || 'LIVE CALL'),
    line: String(data.line || ball.commentary),
    momentType: String(data.momentType || moment.reason),
    createdAt: new Date().toISOString(),
  };
}

function summarizeInningsForAI(inn?: InningsState) {
  if (!inn) return null;
  const topBatters = [...inn.batters]
    .filter((b) => b.didBat)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, 5)
    .map((b) => ({
      name: b.player.name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      sr: b.strikeRate,
      status: b.dismissalText,
    }));

  const topBowlers = [...inn.bowlers]
    .filter((bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
    .slice(0, 5)
    .map((bw) => ({
      name: bw.player.name,
      overs: bw.oversDisplay,
      maidens: bw.maidens,
      runs: bw.runsConceded,
      wickets: bw.wickets,
      economy: bw.economy,
    }));

  const bestPartnership = [...inn.partnerships].sort((a, b) => b.runs - a.runs)[0];

  return {
    team: inn.battingTeam.name,
    shortCode: inn.battingTeam.shortCode,
    bowlingTeam: inn.bowlingTeam.name,
    score: `${inn.runs}/${inn.wickets}`,
    overs: `${inn.oversDisplay}/${inn.totalOversAllowed}.0`,
    crr: inn.currentRunRate,
    extras: inn.extras.total,
    topBatters,
    topBowlers,
    bestPartnership: bestPartnership
      ? `${bestPartnership.batter1Name} & ${bestPartnership.batter2Name}: ${bestPartnership.runs} (${bestPartnership.balls}b)`
      : null,
  };
}

export async function requestPostMatchEditorial(
  match: ComputedMatchState
): Promise<PostMatchEditorial> {
  const payload = {
    matchId: match.config.matchId,
    title: match.config.title,
    venue: match.config.venue,
    format: match.config.format,
    status: match.status,
    resultText: match.resultText,
    winnerTeamName: match.winnerTeamName,
    dlsApplied: match.config.dlsOverride.enabled,
    innings1: summarizeInningsForAI(match.inningsMap[1]),
    innings2: summarizeInningsForAI(match.inningsMap[2]),
  };

  const response = await postJsonSafe('/api/ai/post-match', payload);

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || `Post-match editorial failed (${response.status})`);
  }

  return {
    matchId: match.config.matchId,
    eventCount: match.totalEvents,
    headline: String(data.headline || match.resultText),
    summaryParagraphs: Array.isArray(data.summaryParagraphs)
      ? data.summaryParagraphs.map(String)
      : [],
    keyMoments: Array.isArray(data.keyMoments)
      ? data.keyMoments.map(String)
      : [],
    playerOfTheMatch: {
      playerName: String(data.playerOfTheMatch?.playerName || '—'),
      teamShortCode: String(data.playerOfTheMatch?.teamShortCode || ''),
      performanceLine: String(data.playerOfTheMatch?.performanceLine || ''),
      rationale: String(data.playerOfTheMatch?.rationale || ''),
    },
    generatedAt: new Date().toISOString(),
  };
}
