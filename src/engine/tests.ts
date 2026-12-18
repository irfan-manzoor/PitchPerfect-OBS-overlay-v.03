import { computeMatchState, validateDeliveryEvent } from './cricketEngine';
import {
  FORMAT_TEMPLATES,
  getWagonWheelZoneForShotZone,
  isLeftHandedBatter,
} from './formats';
import { buildEventsFromScript } from './seed';
import { getComputedFromSnapshot, MatchHistoryState, matchReducer } from './store';
import {
  computePointsTable,
  computeTournamentLeaderboards,
  createTournament,
  removeOrResetTournamentFixture,
  resolveTournamentBrackets,
} from './tournament';
import { MatchConfig, Team } from './types';

const TEAM_MELBOURNE: Team = {
  id: 'team_mst',
  name: 'Melbourne Strikers',
  shortCode: 'MST',
  color: '#10B981',
  captainId: 'mst_1',
  wicketkeeperId: 'mst_5',
  players: [
    { id: 'mst_1', name: 'Marcus Reid', shortName: 'M. Reid', role: 'batter', battingStyle: 'RHB', isCaptain: true },
    { id: 'mst_2', name: 'Dev Patel', shortName: 'D. Patel', role: 'batter', battingStyle: 'LHB' },
    { id: 'mst_3', name: 'Callum Fraser', shortName: 'C. Fraser', role: 'batter', battingStyle: 'RHB' },
    { id: 'mst_4', name: 'Hannah Brooks', shortName: 'H. Brooks', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'RM' },
    { id: 'mst_5', name: 'Arjun Nair', shortName: 'A. Nair', role: 'keeper', battingStyle: 'LHB', isWicketkeeper: true },
    { id: 'mst_6', name: 'Liam O’Connor', shortName: 'L. O’Connor', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'OS' },
    { id: 'mst_7', name: 'Toby Grant', shortName: 'T. Grant', role: 'all_rounder', battingStyle: 'LHB', bowlingStyle: 'LMF' },
    { id: 'mst_8', name: 'Rohan Kulkarni', shortName: 'R. Kulkarni', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'LS' },
    { id: 'mst_9', name: 'Samir Haddad', shortName: 'S. Haddad', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RF' },
    { id: 'mst_10', name: 'Nathan Cole', shortName: 'N. Cole', role: 'bowler', battingStyle: 'LHB', bowlingStyle: 'LF' },
    { id: 'mst_11', name: 'Kieran Walsh', shortName: 'K. Walsh', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RFM' },
  ],
  substitutes: [
    { id: 'mst_sub1', name: 'Lucas Vance', shortName: 'L. Vance', role: 'batter', battingStyle: 'RHB', isSubstitute: true },
    { id: 'mst_sub2', name: 'Kabir Gill', shortName: 'K. Gill', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RF', isSubstitute: true },
  ],
};

const TEAM_SURREY: Team = {
  id: 'team_srk',
  name: 'Surrey Knights',
  shortCode: 'SRK',
  color: '#3B82F6',
  captainId: 'srk_1',
  wicketkeeperId: 'srk_5',
  players: [
    { id: 'srk_1', name: 'Oliver Hayes', shortName: 'O. Hayes', role: 'batter', battingStyle: 'RHB', isCaptain: true },
    { id: 'srk_2', name: 'Zain Mahmood', shortName: 'Z. Mahmood', role: 'batter', battingStyle: 'LHB' },
    { id: 'srk_3', name: 'Benji Turner', shortName: 'B. Turner', role: 'batter', battingStyle: 'RHB' },
    { id: 'srk_4', name: 'Priya Menon', shortName: 'P. Menon', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'OB' },
    { id: 'srk_5', name: 'Jack Dawson', shortName: 'J. Dawson', role: 'keeper', battingStyle: 'RHB', isWicketkeeper: true },
    { id: 'srk_6', name: 'Farhan Ali', shortName: 'F. Ali', role: 'all_rounder', battingStyle: 'LHB', bowlingStyle: 'SLA' },
    { id: 'srk_7', name: 'Dylan Marsh', shortName: 'D. Marsh', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'RFM' },
    { id: 'srk_8', name: 'Harry Sutton', shortName: 'H. Sutton', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'LB' },
    { id: 'srk_9', name: 'Tariq Qureshi', shortName: 'T. Qureshi', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RF' },
    { id: 'srk_10', name: 'Alfie Bennett', shortName: 'A. Bennett', role: 'bowler', battingStyle: 'LHB', bowlingStyle: 'LFM' },
    { id: 'srk_11', name: 'Chris Morgan', shortName: 'C. Morgan', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RF' },
  ],
  substitutes: [
    { id: 'srk_sub1', name: 'Noah Price', shortName: 'N. Price', role: 'all_rounder', battingStyle: 'LHB', bowlingStyle: 'RM', isSubstitute: true },
    { id: 'srk_sub2', name: 'Imran Khan', shortName: 'I. Khan', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'LS', isSubstitute: true },
  ],
};

const TEAM_AUCKLAND: Team = {
  id: 'team_aka',
  name: 'Auckland Aces',
  shortCode: 'AKA',
  color: '#F59E0B',
  captainId: 'aka_2',
  wicketkeeperId: 'aka_4',
  players: [
    { id: 'aka_1', name: 'Finn Cooper', shortName: 'F. Cooper', role: 'batter', battingStyle: 'RHB' },
    { id: 'aka_2', name: 'Kane Mercer', shortName: 'K. Mercer', role: 'batter', battingStyle: 'RHB', isCaptain: true },
    { id: 'aka_3', name: 'Rishi Sharma', shortName: 'R. Sharma', role: 'batter', battingStyle: 'LHB' },
    { id: 'aka_4', name: 'Sam Nicholls', shortName: 'S. Nicholls', role: 'keeper', battingStyle: 'LHB', isWicketkeeper: true },
    { id: 'aka_5', name: 'Daryl Ross', shortName: 'D. Ross', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'RM' },
    { id: 'aka_6', name: 'Maya Chen', shortName: 'M. Chen', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'OB' },
    { id: 'aka_7', name: 'Hamish Reid', shortName: 'H. Reid', role: 'all_rounder', battingStyle: 'LHB', bowlingStyle: 'SLA' },
    { id: 'aka_8', name: 'Tane Wiremu', shortName: 'T. Wiremu', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RF' },
    { id: 'aka_9', name: 'Benny Fox', shortName: 'B. Fox', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'LB' },
    { id: 'aka_10', name: 'Trent Silva', shortName: 'T. Silva', role: 'bowler', battingStyle: 'LHB', bowlingStyle: 'LF' },
    { id: 'aka_11', name: 'Oscar Bell', shortName: 'O. Bell', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RFM' },
  ],
  substitutes: [
    { id: 'aka_sub1', name: 'Joel Carter', shortName: 'J. Carter', role: 'batter', battingStyle: 'RHB', isSubstitute: true },
  ],
};

const TEAM_CAPETOWN: Team = {
  id: 'team_ctc',
  name: 'Cape Town Cobras',
  shortCode: 'CTC',
  color: '#8B5CF6',
  captainId: 'ctc_3',
  wicketkeeperId: 'ctc_5',
  players: [
    { id: 'ctc_1', name: 'Reeza Botha', shortName: 'R. Botha', role: 'batter', battingStyle: 'RHB' },
    { id: 'ctc_2', name: 'Aiden Louw', shortName: 'A. Louw', role: 'batter', battingStyle: 'LHB' },
    { id: 'ctc_3', name: 'Siyanda Moyo', shortName: 'S. Moyo', role: 'batter', battingStyle: 'RHB', isCaptain: true },
    { id: 'ctc_4', name: 'Jonty Meyer', shortName: 'J. Meyer', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'RM' },
    { id: 'ctc_5', name: 'Quinton Vries', shortName: 'Q. Vries', role: 'keeper', battingStyle: 'LHB', isWicketkeeper: true },
    { id: 'ctc_6', name: 'Kagiso Ndlovu', shortName: 'K. Ndlovu', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'RFM' },
    { id: 'ctc_7', name: 'Tabraiz Adams', shortName: 'T. Adams', role: 'all_rounder', battingStyle: 'LHB', bowlingStyle: 'SLW' },
    { id: 'ctc_8', name: 'Lungi Pieterse', shortName: 'L. Pieterse', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RF' },
    { id: 'ctc_9', name: 'Anrich Steyn', shortName: 'A. Steyn', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'RF' },
    { id: 'ctc_10', name: 'Keshav Naidoo', shortName: 'K. Naidoo', role: 'bowler', battingStyle: 'RHB', bowlingStyle: 'SLA' },
    { id: 'ctc_11', name: 'Marco Jacobs', shortName: 'M. Jacobs', role: 'bowler', battingStyle: 'LHB', bowlingStyle: 'LF' },
  ],
  substitutes: [
    { id: 'ctc_sub1', name: 'Pieter Basson', shortName: 'P. Basson', role: 'all_rounder', battingStyle: 'RHB', bowlingStyle: 'OB', isSubstitute: true },
  ],
};

function createDefaultConfig(overrides?: Partial<MatchConfig>): MatchConfig {
  const format = overrides?.format ?? 'T20';
  const template = FORMAT_TEMPLATES[format];
  return {
    matchId: overrides?.matchId ?? 'match_test',
    title: overrides?.title ?? 'Melbourne Strikers vs Surrey Knights',
    venue: overrides?.venue ?? 'Test Ground',
    format,
    totalOvers: overrides?.totalOvers ?? template.totalOvers,
    maxOversPerBowler: overrides?.maxOversPerBowler ?? template.maxOversPerBowler,
    powerplays: overrides?.powerplays ?? template.powerplays.map((p) => ({ ...p })),
    teamA: overrides?.teamA ?? TEAM_MELBOURNE,
    teamB: overrides?.teamB ?? TEAM_SURREY,
    battingFirstTeamId: overrides?.battingFirstTeamId ?? TEAM_MELBOURNE.id,
    tossWinnerTeamId: overrides?.tossWinnerTeamId ?? TEAM_MELBOURNE.id,
    tossDecision: overrides?.tossDecision ?? 'bat',
    catchRuleVersion: overrides?.catchRuleVersion ?? 'modern_2022',
    rules: overrides?.rules,
    dlsOverride: overrides?.dlsOverride ?? {
      enabled: false,
      revisedOvers: 15,
      revisedTarget: 135,
      note: '',
    },
  };
}

export interface RuleTestResult {
  id: string;
  category:
    | 'Extras'
    | 'Dismissals'
    | 'Strike & Overs'
    | 'Undo & Edit'
    | 'Formats & DLS'
    | 'Super Over'
    | 'Tournament & NRR'
    | 'Match Rules';
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  detail: string;
}

function assertTest(
  id: string,
  category: RuleTestResult['category'],
  name: string,
  condition: boolean,
  expected: string,
  actual: string,
  detail: string
): RuleTestResult {
  return { id, category, name, passed: condition, expected, actual, detail };
}

export function runAllRuleTests(): RuleTestResult[] {
  const results: RuleTestResult[] = [];

  // 1. Over boundary rollover (0.6 -> 1.1) & end-of-over strike swap
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 1 }, // odd run on 6th ball cancels end-of-over swap!
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const ok =
      st.oversDisplay === '1.0' &&
      st.nextOver === 1 &&
      st.nextBallInOver === 1 &&
      st.strikerId === 'mst_1' &&
      st.requiresBowlerChange;
    results.push(
      assertTest(
        't01',
        'Strike & Overs',
        'Over boundary rollover & odd run cancels end-of-over swap',
        ok,
        'ov=1.0, next=1.1, striker=mst_1, requiresBowlerChange=true',
        `ov=${st.oversDisplay}, next=${st.nextOver}.${st.nextBallInOver}, striker=${st.strikerId}, requiresBowlerChange=${st.requiresBowlerChange}`,
        '1 run on 0.6 rotates strike once and end-of-over rotates back so mst_1 retains strike for 1.1.'
      )
    );
  }

  // 2. Wide + 2 ran (3Wd)
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'wide', extraRuns: 3 },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const b1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const bw = st.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok =
      st.runs === 3 &&
      st.legalBalls === 0 &&
      st.extras.wides === 3 &&
      b1.balls === 0 &&
      bw.runsConceded === 3 &&
      bw.wides === 1 &&
      st.strikerId === 'mst_1'; // 2 runs ran = even, no strike swap
    results.push(
      assertTest(
        't02',
        'Extras',
        'Wide + 2 ran (3Wd) charges bowler, 0 balls faced, illegal delivery',
        ok,
        'score=3, legal=0, wides=3, batterBalls=0, bowlerR=3, striker=mst_1',
        `score=${st.runs}, legal=${st.legalBalls}, wides=${st.extras.wides}, batterBalls=${b1.balls}, bowlerR=${bw.runsConceded}, striker=${st.strikerId}`,
        'All 3 runs count as wide extras against the bowler; 2 additional runs ran do not rotate strike.'
      )
    );
  }

  // 3. Combined No-Ball + 4 off bat + Free Hit armed
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'noball', extraRuns: 1, runsOffBat: 4 },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const b1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const bw = st.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok =
      st.runs === 5 &&
      st.legalBalls === 0 &&
      st.extras.noballs === 1 &&
      b1.runs === 4 &&
      b1.fours === 1 &&
      b1.balls === 1 &&
      bw.runsConceded === 5 &&
      st.isFreeHit === true;
    results.push(
      assertTest(
        't03',
        'Extras',
        'Combined No-Ball + 4 off bat & Free Hit arming',
        ok,
        'score=5, legal=0, batter=4(1), bowlerR=5, NB=1, freeHit=true',
        `score=${st.runs}, legal=${st.legalBalls}, batter=${b1.runs}(${b1.balls}), bowlerR=${bw.runsConceded}, NB=${st.extras.noballs}, freeHit=${st.isFreeHit}`,
        'Bat runs go to batter and bowler; NB penalty adds to bowler & extras; next ball is a Free Hit.'
      )
    );
  }

  // 4. Combined No-Ball + 2 Byes
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'noball', extraRuns: 3, noballExtraKind: 'bye' },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const b1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const bw = st.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok =
      st.runs === 3 &&
      st.extras.noballs === 1 &&
      st.extras.byes === 2 &&
      b1.runs === 0 &&
      b1.balls === 1 &&
      bw.runsConceded === 1 &&
      st.isFreeHit === true;
    results.push(
      assertTest(
        't04',
        'Extras',
        'Combined No-Ball + 2 Byes isolates bowler charge',
        ok,
        'score=3, NB=1, Byes=2, batterR=0, bowlerR=1',
        `score=${st.runs}, NB=${st.extras.noballs}, Byes=${st.extras.byes}, batterR=${b1.runs}, bowlerR=${bw.runsConceded}`,
        'Only the 1 No-Ball penalty is charged to the bowler; 2 byes go strictly to team extras.'
      )
    );
  }

  // 5. Bye & Leg-Bye do not charge bowler & preserve maiden over
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', extraType: 'bye', extraRuns: 2 },
      { bowlerId: 'srk_11', extraType: 'legbye', extraRuns: 1 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const bw = st.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok =
      st.runs === 3 &&
      st.extras.byes === 2 &&
      st.extras.legbyes === 1 &&
      bw.runsConceded === 0 &&
      bw.maidens === 1 &&
      bw.dots === 6;
    results.push(
      assertTest(
        't05',
        'Extras',
        'Maiden over preserved across Byes and Leg-Byes',
        ok,
        'team=3, B=2, LB=1, bowlerR=0, maidens=1, dots=6',
        `team=${st.runs}, B=${st.extras.byes}, LB=${st.extras.legbyes}, bowlerR=${bw.runsConceded}, maidens=${bw.maidens}, dots=${bw.dots}`,
        'Byes and leg-byes are legal deliveries not charged to the bowler, so the over remains a maiden.'
      )
    );
  }

  // 6. Wide breaks a maiden over
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'wide', extraRuns: 1 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const bw = st.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok = bw.maidens === 0 && bw.runsConceded === 1 && bw.oversDisplay === '1.0';
    results.push(
      assertTest(
        't06',
        'Strike & Overs',
        'Wide delivery breaks a maiden over',
        ok,
        'maidens=0, bowlerR=1, overs=1.0',
        `maidens=${bw.maidens}, bowlerR=${bw.runsConceded}, overs=${bw.oversDisplay}`,
        'A single wide charged to the bowler disqualifies a maiden even when all 6 legal balls are dots.'
      )
    );
  }

  // 7. Penalty runs
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'penalty', extraRuns: 5 },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const bw = st.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok = st.runs === 5 && st.extras.penalty === 5 && st.legalBalls === 0 && bw.runsConceded === 0;
    results.push(
      assertTest(
        't07',
        'Extras',
        'Penalty runs add to team total without advancing legal balls or bowler runs',
        ok,
        'team=5, penalty=5, legal=0, bowlerR=0',
        `team=${st.runs}, penalty=${st.extras.penalty}, legal=${st.legalBalls}, bowlerR=${bw.runsConceded}`,
        'Penalty runs are isolated from bowler figures and do not consume a delivery.'
      )
    );
  }

  // 8. Free Hit protection validation
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'noball', extraRuns: 1 },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    const vLbw = validateDeliveryEvent(
      {
        extraType: 'none',
        extraRuns: 0,
        runsOffBat: 0,
        wicketType: 'lbw',
        dismissedPlayerId: 'mst_1',
        fielderId: null,
        bowlerId: 'srk_11',
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
      },
      inn
    );
    const vRunOut = validateDeliveryEvent(
      {
        extraType: 'none',
        extraRuns: 0,
        runsOffBat: 0,
        wicketType: 'run_out',
        dismissedPlayerId: 'mst_1',
        fielderId: 'srk_2',
        bowlerId: 'srk_11',
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
      },
      inn
    );
    const ok = !vLbw.valid && vRunOut.valid;
    results.push(
      assertTest(
        't08',
        'Dismissals',
        'Free Hit rejects LBW and allows Run Out',
        ok,
        'lbwValid=false, runOutValid=true',
        `lbwValid=${vLbw.valid}, runOutValid=${vRunOut.valid}`,
        'Free Hit keeps the batter protected from bowler-credited dismissals while permitting run outs.'
      )
    );
  }

  // 9. Wide carries Free Hit forward
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'noball', extraRuns: 1 },
      { bowlerId: 'srk_11', extraType: 'wide', extraRuns: 1 },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    results.push(
      assertTest(
        't09',
        'Extras',
        'Wide on Free Hit retains Free Hit for next legal ball',
        inn.isFreeHit === true,
        'isFreeHit=true',
        `isFreeHit=${inn.isFreeHit}`,
        'Illegal deliveries do not consume a pending Free Hit.'
      )
    );
  }

  // 10. All 10 dismissals count & bowler credit accuracy
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', wicketType: 'bowled' },
      { bowlerId: 'srk_11', wicketType: 'caught', fielderId: 'srk_2' },
      { bowlerId: 'srk_11', wicketType: 'lbw' },
      { bowlerId: 'srk_11', wicketType: 'run_out', fielderId: 'srk_3' },
      { bowlerId: 'srk_11', wicketType: 'stumped', fielderId: 'srk_5' },
      { bowlerId: 'srk_11', wicketType: 'hit_wicket', nextBowlerId: 'srk_10' },
      { bowlerId: 'srk_10', wicketType: 'retired_hurt' },
      { bowlerId: 'srk_10', wicketType: 'retired_out' },
      { bowlerId: 'srk_10', wicketType: 'obstructing_field' },
      { bowlerId: 'srk_10', wicketType: 'timed_out' },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    const bw1 = inn.bowlers.find((b) => b.playerId === 'srk_11')!;
    const bw2 = inn.bowlers.find((b) => b.playerId === 'srk_10')!;
    // 9 team wickets (retired_hurt does NOT count); 5 credited to srk_11 (all except run_out); 0 to srk_10
    const ok = inn.wickets === 9 && bw1.wickets === 5 && bw2.wickets === 0;
    results.push(
      assertTest(
        't10',
        'Dismissals',
        'All 10 dismissal types credit team wickets & bowler accurately',
        ok,
        'teamWickets=9 (excl. ret. hurt), srk_11=5, srk_10=0',
        `teamWickets=${inn.wickets}, srk_11=${bw1.wickets}, srk_10=${bw2.wickets}`,
        'Bowled, Caught, LBW, Stumped, Hit Wicket credit bowler; Run Out, Retired Out, Obs. Field, Timed Out do not; Retired Hurt is not a wicket.'
      )
    );
  }

  // 11. Catch strike-crossing (MCC 2022+ vs Legacy Pre-2022)
  {
    const modernCfg = createDefaultConfig({ catchRuleVersion: 'modern_2022' });
    const legacyCfg = createDefaultConfig({ catchRuleVersion: 'legacy_pre_2022' });
    const script = [
      { bowlerId: 'srk_11', wicketType: 'caught' as const, fielderId: 'srk_2', crossingsCompleted: true },
    ];
    const modSt = computeMatchState(modernCfg, buildEventsFromScript(modernCfg, script)).activeInnings;
    const legSt = computeMatchState(legacyCfg, buildEventsFromScript(legacyCfg, script)).activeInnings;
    const ok = modSt.strikerId === 'mst_3' && legSt.strikerId === 'mst_2';
    results.push(
      assertTest(
        't11',
        'Dismissals',
        'Catch strike-crossing toggles cleanly (MCC 2022+ vs Pre-2022)',
        ok,
        'modern=mst_3 (new batter), legacy=mst_2 (crossed)',
        `modern=${modSt.strikerId}, legacy=${legSt.strikerId}`,
        'Modern 2022 MCC Law sends incoming batter to strike even if batters crossed; legacy swaps strike.'
      )
    );
  }

  // 12. Run-out non-striker with crossing completed
  {
    const cfg = createDefaultConfig();
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', wicketType: 'run_out', dismissedEnd: 'non_striker', crossingsCompleted: true, runsOffBat: 1 },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    // mst_1 & mst_2 crossed, so mst_2 (original non-striker) is dismissed at striker's end; mst_3 fills striker's end, mst_1 stays at non-striker
    const ok = inn.strikerId === 'mst_3' && inn.nonStrikerId === 'mst_1';
    results.push(
      assertTest(
        't12',
        'Dismissals',
        'Run out after crossing places incoming batter at vacated end',
        ok,
        'striker=mst_3, nonStriker=mst_1',
        `striker=${inn.strikerId}, nonStriker=${inn.nonStrikerId}`,
        'Original non-striker crossed into striker’s end and was run out there, so incoming mst_3 takes strike.'
      )
    );
  }

  // 13. Bowler consecutive over & quota enforcement
  {
    const cfg = createDefaultConfig({
      format: 'CUSTOM',
      totalOvers: 4,
      maxOversPerBowler: 1,
    });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    const v = validateDeliveryEvent(
      {
        extraType: 'none',
        extraRuns: 0,
        runsOffBat: 0,
        wicketType: 'none',
        dismissedPlayerId: null,
        fielderId: null,
        bowlerId: 'srk_11',
        strikerId: inn.strikerId ?? 'mst_1',
        nonStrikerId: inn.nonStrikerId ?? 'mst_2',
      },
      inn
    );
    results.push(
      assertTest(
        't13',
        'Formats & DLS',
        'Enforces max overs/bowler quota & no consecutive overs',
        !v.valid && v.errors.length >= 2,
        'valid=false, >=2 errors (consecutive + quota)',
        `valid=${v.valid}, errors=${v.errors.length}`,
        'Bowler srk_11 hit both the 1-over quota and the consecutive-over restriction.'
      )
    );
  }

  // 14. T20 & ODI Powerplay phase mapping
  {
    const t20 = FORMAT_TEMPLATES.T20;
    const odi = FORMAT_TEMPLATES.ODI;
    const t20Cfg = createDefaultConfig({ format: 'T20' });
    const odiCfg = createDefaultConfig({ format: 'ODI' });
    const t20Inn = computeMatchState(t20Cfg, []).activeInnings;
    const odiBalls = Array.from({ length: 60 }, () => ({ bowlerId: 'srk_11', runsOffBat: 0 })); // 10 overs done -> over 11 (P2)
    const odiInn = computeMatchState(odiCfg, buildEventsFromScript(odiCfg, odiBalls)).activeInnings;
    const ok =
      t20.maxOversPerBowler === 4 &&
      t20Inn.activePowerplay?.label === 'P1 (1–6)' &&
      odi.maxOversPerBowler === 10 &&
      odiInn.activePowerplay?.label === 'P2 (11–40)';
    results.push(
      assertTest(
        't14',
        'Formats & DLS',
        'Powerplay transitions for T20 (1–6) and ODI (P1/P2/P3)',
        ok,
        'T20=P1 (1–6) max 4, ODI ov11=P2 (11–40) max 10',
        `T20=${t20Inn.activePowerplay?.label} max ${t20.maxOversPerBowler}, ODI ov11=${odiInn.activePowerplay?.label} max ${odi.maxOversPerBowler}`,
        'Active powerplay resolves dynamically from the current over index.'
      )
    );
  }

  // 15. CRR, RRR & remaining balls with DLS override
  {
    const cfg = createDefaultConfig({
      format: 'ODI',
      dlsOverride: { enabled: true, revisedOvers: 10, revisedTarget: 81 },
    });
    const evs = buildEventsFromScript(cfg, [
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 6 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 4 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 2 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 4 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 1 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 1 }, // 12 runs in 1.0 ov -> need 69 off 54 balls
    ]);
    const st = computeMatchState(cfg, evs).inningsMap[2];
    const expectedRRR = Math.round(((69 / 54) * 6) * 100) / 100;
    const ok =
      st.isDlsApplied &&
      st.target === 81 &&
      st.remainingBalls === 54 &&
      st.currentRunRate === 12 &&
      st.requiredRunRate === expectedRRR;
    results.push(
      assertTest(
        't15',
        'Formats & DLS',
        'DLS revised target & overs recalculate CRR, RRR & remaining balls',
        ok,
        `target=81, rem=54, CRR=12, RRR=${expectedRRR}`,
        `target=${st.target}, rem=${st.remainingBalls}, CRR=${st.currentRunRate}, RRR=${st.requiredRunRate}`,
        'DLS override supersedes 1st-innings score and shortens innings cleanly.'
      )
    );
  }

  // 16. Infinite Undo across over boundary & wicket restores exact state
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: [],
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    const record = (runsOffBat: number, wicketType: 'none' | 'bowled' = 'none') => {
      const c = getComputedFromSnapshot(h.present).activeInnings;
      h = matchReducer(h, {
        type: 'RECORD_DELIVERY',
        payload: {
          innings: 1,
          strikerId: c.strikerId ?? 'mst_1',
          nonStrikerId: c.nonStrikerId ?? 'mst_2',
          bowlerId: c.requiresBowlerChange ? 'srk_10' : c.currentBowlerId ?? 'srk_11',
          runsOffBat,
          extraType: 'none',
          extraRuns: 0,
          wicketType,
        },
      });
    };
    // Bowl 5 balls, snapshot exact state
    record(1);
    record(4);
    record(0);
    record(2);
    record(0);
    const snapBefore = getComputedFromSnapshot(h.present).activeInnings;
    // Cross over boundary with wicket on 0.6 and bat ball on 1.1
    record(0, 'bowled');
    record(6);
    // Undo 2 balls back across over boundary & wicket
    h = matchReducer(h, { type: 'UNDO_COUNT', count: 2 });
    const snapAfter = getComputedFromSnapshot(h.present).activeInnings;
    const ok =
      snapAfter.runs === snapBefore.runs &&
      snapAfter.wickets === snapBefore.wickets &&
      snapAfter.oversDisplay === snapBefore.oversDisplay &&
      snapAfter.strikerId === snapBefore.strikerId &&
      snapAfter.nonStrikerId === snapBefore.nonStrikerId &&
      snapAfter.currentBowlerId === snapBefore.currentBowlerId &&
      h.future.length === 2;
    results.push(
      assertTest(
        't16',
        'Undo & Edit',
        'Multi-ball Undo across over boundary & wicket restores exact state',
        ok,
        `score=${snapBefore.runs}/${snapBefore.wickets} (${snapBefore.oversDisplay}), striker=${snapBefore.strikerId}, future=2`,
        `score=${snapAfter.runs}/${snapAfter.wickets} (${snapAfter.oversDisplay}), striker=${snapAfter.strikerId}, future=${h.future.length}`,
        'Event-sourced history restores exact striker, non-striker, bowler, wickets, and over count.'
      )
    );
  }

  // 17. Timeline editing recalculates downstream state
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 1 },
      { bowlerId: 'srk_11', runsOffBat: 2 },
      { bowlerId: 'srk_11', runsOffBat: 4 },
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    const targetId = evs[0].eventId;
    // Edit ball 0.1 from 1 run -> 6 runs (diff = +5)
    h = matchReducer(h, { type: 'EDIT_EVENT', eventId: targetId, patch: { runsOffBat: 6 } });
    const st = getComputedFromSnapshot(h.present).activeInnings;
    const b1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const bw = st.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok = st.runs === 12 && b1.runs === 6 && b1.sixes === 1 && bw.runsConceded === 12;
    results.push(
      assertTest(
        't17',
        'Undo & Edit',
        'Editing past ball recalculates downstream score, batter, bowler & CRR',
        ok,
        'team=12, mst_1=6 (1 six), srk_11=12',
        `team=${st.runs}, mst_1=${b1.runs} (${b1.sixes} six), srk_11=${bw.runsConceded}`,
        'Changing ball 0.1 from 1 to 6 recomputes every downstream figure from the event log.'
      )
    );
  }

  // 18. Delete event & automatic legal ball re-indexing
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 1 },
      { bowlerId: 'srk_11', runsOffBat: 4 },
      { bowlerId: 'srk_11', runsOffBat: 2 },
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    h = matchReducer(h, { type: 'DELETE_EVENT', eventId: evs[1].eventId });
    const st = getComputedFromSnapshot(h.present).activeInnings;
    const lastEv = h.present.events[1];
    const ok = st.runs === 3 && st.oversDisplay === '0.2' && lastEv.ballInOver === 2;
    results.push(
      assertTest(
        't18',
        'Undo & Edit',
        'Deleting past delivery re-indexes remaining ball numbers cleanly',
        ok,
        'team=3, overs=0.2, lastBallInOver=2',
        `team=${st.runs}, overs=${st.oversDisplay}, lastBallInOver=${lastEv.ballInOver}`,
        'Removing ball 0.2 shifts ball 0.3 back to 0.2 and adjusts team totals cleanly.'
      )
    );
  }

  // 19. Tie detection & Super Over tie-breaker (1 over, 2 wickets max)
  {
    const cfg = createDefaultConfig({ format: 'CUSTOM', totalOvers: 1, maxOversPerBowler: 1 });
    const evs = buildEventsFromScript(cfg, [
      // Inn 1: 6 runs
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 6 },
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
      // Inn 2: 6 runs -> Tied!
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 4 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 2 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
      { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
    ]);
    const tiedState = computeMatchState(cfg, evs);
    // Play Super Over (Innings 3 & 4)
    const soEvents = [
      ...evs,
      ...buildEventsFromScript(cfg, [
        { innings: 3, bowlerId: 'mst_11', wicketType: 'bowled' },
        { innings: 3, bowlerId: 'mst_11', wicketType: 'caught', fielderId: 'mst_2' }, // 2 wickets = all out in Super Over!
      ]),
    ];
    const soState = computeMatchState(cfg, soEvents);
    const ok =
      tiedState.status === 'tied' &&
      tiedState.canStartSuperOver &&
      soState.inningsMap[3].isComplete &&
      soState.inningsMap[3].completionReason === 'all_out' &&
      soState.inningsMap[3].maxWickets === 2;
    results.push(
      assertTest(
        't19',
        'Super Over',
        'Tie triggers Super Over with 1-over / 2-wicket max cap',
        ok,
        'tied=true, SO_maxWkts=2, SO_complete=all_out',
        `tied=${tiedState.status === 'tied'}, SO_maxWkts=${soState.inningsMap[3].maxWickets}, SO_complete=${soState.inningsMap[3].completionReason}`,
        'Tied matches expose Super Over innings 3 & 4 where 2 wickets end the innings immediately.'
      )
    );
  }

  // 20. Partnership & Fall of Wickets tracking
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 4 },
      { bowlerId: 'srk_11', runsOffBat: 6 },
      { bowlerId: 'srk_11', wicketType: 'bowled' },
      { bowlerId: 'srk_11', runsOffBat: 2 },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    const ok =
      inn.fallOfWickets.length === 1 &&
      inn.fallOfWickets[0].score === 10 &&
      inn.fallOfWickets[0].oversDisplay === '0.3' &&
      inn.partnerships.length === 2 &&
      inn.partnerships[0].runs === 10 &&
      inn.partnerships[1].runs === 2 &&
      inn.activePartnership?.isActive === true;
    results.push(
      assertTest(
        't20',
        'Strike & Overs',
        'Partnerships and Fall of Wickets derive accurately from event log',
        ok,
        'FOW=[10 at 0.3], partnerships=[10, 2*]',
        `FOW=[${inn.fallOfWickets[0]?.score} at ${inn.fallOfWickets[0]?.oversDisplay}], partnerships=[${inn.partnerships.map((p) => p.runs).join(', ')}]`,
        'Closing partnership freezes at wicket fall and new active partnership begins automatically.'
      )
    );
  }

  // 21. Immutability guarantee on DeliveryEvent objects
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [{ bowlerId: 'srk_11', runsOffBat: 4 }]);
    const frozen = Object.isFrozen(evs[0]);
    results.push(
      assertTest(
        't21',
        'Undo & Edit',
        'DeliveryEvent objects are frozen and immutable',
        frozen,
        'Object.isFrozen(event)=true',
        `Object.isFrozen(event)=${frozen}`,
        'Events are frozen on creation; edits produce new immutable copies rather than mutating history.'
      )
    );
  }

  // 22. Official NRR All-Out rule uses full allotted overs quota as denominator
  {
    const trn = createTournament({
      name: 'NRR Check',
      format: 'round_robin',
      matchFormat: 'CUSTOM',
      totalOvers: 4,
      maxOversPerBowler: 2,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND],
    });
    const fix = trn.fixtures.find(
      (f) =>
        (f.teamAId === TEAM_MELBOURNE.id && f.teamBId === TEAM_SURREY.id) ||
        (f.teamAId === TEAM_SURREY.id && f.teamBId === TEAM_MELBOURNE.id)
    )!;
    const cfg = {
      ...fix.config!,
      teamA: TEAM_MELBOURNE,
      teamB: TEAM_SURREY,
      battingFirstTeamId: TEAM_MELBOURNE.id,
      tossWinnerTeamId: TEAM_MELBOURNE.id,
      tossDecision: 'bat' as const,
    };
    // Inn 1 (MST): 40 runs in 4.0 overs (24 balls)
    // Inn 2 (SRK): All out (10 wickets) for 20 runs in 2.0 overs (12 balls) -> NRR denominator MUST be 4.0 overs!
    const script: Parameters<typeof buildEventsFromScript>[1] = [];
    for (let i = 0; i < 24; i++) {
      const ov = Math.floor(i / 6);
      script.push({
        innings: 1,
        bowlerId: ov % 2 === 0 ? 'srk_11' : 'srk_10',
        runsOffBat: i < 10 ? 4 : 0,
      });
    }
    // 10 wickets in 12 balls (2 overs) with 20 runs -> all out in 2.0 overs of 4.0 quota
    for (let i = 0; i < 10; i++) {
      const ov = Math.floor(i / 6);
      script.push({
        innings: 2,
        bowlerId: ov % 2 === 0 ? 'mst_11' : 'mst_10',
        runsOffBat: i < 5 ? 4 : 0,
        wicketType: 'bowled',
      });
    }
    const evs = buildEventsFromScript(cfg, script);
    const updated = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) =>
        f.id === fix.id ? { ...f, config: cfg, events: evs, status: 'completed' } : f
      ),
    });
    const table = computePointsTable(updated);
    const mstRow = table.find((r) => r.team.id === TEAM_MELBOURNE.id)!;
    const srkRow = table.find((r) => r.team.id === TEAM_SURREY.id)!;
    // MST NRR = (40/4) - (20/4) = +5.000 (NOT 40/4 - 20/2 = 0.000!)
    const ok =
      mstRow.points === 2 &&
      mstRow.nrr === 5 &&
      srkRow.nrr === -5 &&
      srkRow.allOutQuotaAdjustments === 1;
    results.push(
      assertTest(
        't22',
        'Tournament & NRR',
        'Official NRR All-Out rule uses full overs quota instead of actual overs',
        ok,
        'MST NRR=+5.000, SRK NRR=-5.000, allOutAdj=1',
        `MST NRR=${mstRow.nrr.toFixed(3)}, SRK NRR=${srkRow.nrr.toFixed(3)}, allOutAdj=${srkRow.allOutQuotaAdjustments}`,
        'When Surrey Knights are bowled out in 2.0 of 4.0 overs, NRR divides their 20 runs by full 4.0 overs quota.'
      )
    );
  }

  // 23. No Result awards 1 point each and preserves 0.000 NRR
  {
    const trn = createTournament({
      name: 'Washout Check',
      format: 'round_robin',
      matchFormat: 'T20',
      totalOvers: 20,
      maxOversPerBowler: 4,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND],
    });
    const fix = trn.fixtures.find(
      (f) =>
        (f.teamAId === TEAM_MELBOURNE.id && f.teamBId === TEAM_SURREY.id) ||
        (f.teamAId === TEAM_SURREY.id && f.teamBId === TEAM_MELBOURNE.id)
    )!;
    const updated = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) =>
        f.id === fix.id ? { ...f, status: 'no_result' } : f
      ),
    });
    const table = computePointsTable(updated);
    const mst = table.find((r) => r.team.id === TEAM_MELBOURNE.id)!;
    const srk = table.find((r) => r.team.id === TEAM_SURREY.id)!;
    const ok = mst.noResult === 1 && mst.points === 1 && srk.points === 1 && mst.nrr === 0;
    results.push(
      assertTest(
        't23',
        'Tournament & NRR',
        'No Result fixture awards 1 point each with 0 NRR impact',
        ok,
        'NR=1, Pts=1 each, NRR=0.000',
        `NR=${mst.noResult}, Pts=${mst.points}/${srk.points}, NRR=${mst.nrr.toFixed(3)}`,
        'Abandoned fixtures increment Played & NR (+1 pt) without distorting NRR denominators.'
      )
    );
  }

  // 24. IPL-Style Playoffs bracket resolution (Q1, Eliminator, Q2, Final)
  {
    const trn = createTournament({
      name: 'IPL Bracket Test',
      format: 'ipl_playoffs',
      matchFormat: 'CUSTOM',
      totalOvers: 2,
      maxOversPerBowler: 1,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND, TEAM_CAPETOWN],
    });
    // Complete all 6 league fixtures with teamA always winning decisively
    let withLeague = {
      ...trn,
      fixtures: trn.fixtures.map((f) => {
        if (f.stage !== 'league' || !f.config) return f;
        const evs = buildEventsFromScript(f.config, [
          ...Array.from({ length: 12 }, (_, idx) => ({
            innings: 1,
            bowlerId:
              idx < 6
                ? f.config!.teamB.players[10].id
                : f.config!.teamB.players[9].id,
            runsOffBat: 4,
          })),
          ...Array.from({ length: 12 }, (_, idx) => ({
            innings: 2,
            bowlerId:
              idx < 6
                ? f.config!.teamA.players[10].id
                : f.config!.teamA.players[9].id,
            runsOffBat: 1,
          })),
        ]);
        return { ...f, events: evs, status: 'completed' as const };
      }),
    };
    withLeague = resolveTournamentBrackets(withLeague);
    const table = computePointsTable(withLeague);
    const q1 = withLeague.fixtures.find((f) => f.stage === 'qualifier_1')!;
    const elim = withLeague.fixtures.find((f) => f.stage === 'eliminator')!;
    const ok =
      q1.teamAId === table[0].team.id &&
      q1.teamBId === table[1].team.id &&
      elim.teamAId === table[2].team.id &&
      elim.teamBId === table[3].team.id;
    results.push(
      assertTest(
        't24',
        'Tournament & NRR',
        'IPL Playoffs dynamically seeds Q1 (#1 vs #2) and Eliminator (#3 vs #4)',
        ok,
        `Q1=${table[0].team.shortCode}v${table[1].team.shortCode}, Elim=${table[2].team.shortCode}v${table[3].team.shortCode}`,
        `Q1=${q1.teamAId}v${q1.teamBId}, Elim=${elim.teamAId}v${elim.teamBId}`,
        'Once all league fixtures complete, playoff slots populate directly from sorted Pts & NRR standings.'
      )
    );
  }

  // 25. Leaderboards & MVP aggregation across matches
  {
    const trn = createTournament({
      name: 'Leaderboard Check',
      format: 'round_robin',
      matchFormat: 'CUSTOM',
      totalOvers: 2,
      maxOversPerBowler: 1,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND],
    });
    const fix = trn.fixtures.find(
      (f) =>
        (f.teamAId === TEAM_MELBOURNE.id && f.teamBId === TEAM_SURREY.id) ||
        (f.teamAId === TEAM_SURREY.id && f.teamBId === TEAM_MELBOURNE.id)
    )!;
    const cfg = {
      ...fix.config!,
      teamA: TEAM_MELBOURNE,
      teamB: TEAM_SURREY,
      battingFirstTeamId: TEAM_MELBOURNE.id,
    };
    const evs = buildEventsFromScript(cfg, [
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 6 },
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 6 },
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 4 },
      { innings: 1, bowlerId: 'srk_11', wicketType: 'caught', fielderId: 'srk_2' },
    ]);
    const updated = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) =>
        f.id === fix.id ? { ...f, config: cfg, events: evs, status: 'live' } : f
      ),
    });
    const lb = computeTournamentLeaderboards(updated);
    const topBat = lb.mostRuns[0];
    const topBowl = lb.mostWickets[0];
    const topMvp = lb.mvp[0];
    const ok =
      topBat?.playerId === 'mst_1' &&
      topBat?.runs === 16 &&
      topBat?.sixes === 2 &&
      topBowl?.playerId === 'srk_11' &&
      topBowl?.wickets === 1 &&
      Boolean(topMvp && topMvp.totalPoints >= 20);
    results.push(
      assertTest(
        't25',
        'Tournament & NRR',
        'Tournament Leaderboards & MVP aggregate batting, bowling & fielding points',
        ok,
        'MostRuns=mst_1 (16, 2x6s), MostWkts=srk_11 (1), MVP>20pts',
        `MostRuns=${topBat?.playerId}(${topBat?.runs},${topBat?.sixes}x6s), MostWkts=${topBowl?.playerId}(${topBowl?.wickets}), MVP=${topMvp?.playerId}(${topMvp?.totalPoints})`,
        'Aggregates live/completed fixture logs into Most Runs, Most Sixes, Most Wickets, Best Economy, and MVP.'
      )
    );
  }

  // 26. Downstream strike recomputation after timeline edit
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 1 }, // mst_1 faces, rotates to mst_2
      { bowlerId: 'srk_11', runsOffBat: 4 }, // mst_2 faces -> 4 runs
      { bowlerId: 'srk_11', runsOffBat: 2 }, // mst_2 faces -> 2 runs
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    // Edit ball 0.1 from 1 run -> 4 runs with recomputeDownstreamStrike=true
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: evs[0].eventId,
      patch: { runsOffBat: 4 },
      recomputeDownstreamStrike: true,
    });
    const st = getComputedFromSnapshot(h.present).activeInnings;
    const mst1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const mst2 = st.batters.find((b) => b.playerId === 'mst_2')!;
    const ok =
      st.runs === 10 &&
      h.present.events[1].strikerId === 'mst_1' &&
      mst1.runs === 10 &&
      mst2.runs === 0 &&
      st.overs[0].balls.length === 3 &&
      st.overs[0].runRateAtEnd === st.currentRunRate;
    results.push(
      assertTest(
        't26',
        'Undo & Edit',
        'Timeline edit with recomputeDownstreamStrike updates subsequent strikers & OverSummary',
        ok,
        'runs=10, ball2 striker=mst_1, mst_1=10, mst_2=0, over.runRateAtEnd=CRR',
        `runs=${st.runs}, ball2 striker=${h.present.events[1].strikerId}, mst_1=${mst1.runs}, mst_2=${mst2.runs}, ovRR=${st.overs[0].runRateAtEnd}/${st.currentRunRate}`,
        'Changing ball 0.1 from an odd single to a 4 keeps mst_1 on strike for balls 0.2 and 0.3 downstream.'
      )
    );
  }

  // 27. Free Hit clears cleanly when chase wins on a No-Ball
  {
    const cfg = createDefaultConfig({ format: 'CUSTOM', totalOvers: 2, maxOversPerBowler: 1 });
    const evs = buildEventsFromScript(cfg, [
      ...Array.from({ length: 12 }, (_, idx) => ({
        innings: 1,
        bowlerId: idx < 6 ? 'srk_11' : 'srk_10',
        runsOffBat: 0,
      })), // Target = 1
      { innings: 2, bowlerId: 'mst_11', extraType: 'noball', extraRuns: 1 }, // Chase reaches 1 immediately!
    ]);
    const st = computeMatchState(cfg, evs);
    const inn2 = st.inningsMap[2];
    const ok =
      st.status === 'completed' &&
      inn2.isComplete &&
      inn2.completionReason === 'target_reached' &&
      inn2.isFreeHit === false;
    results.push(
      assertTest(
        't27',
        'Extras',
        'Free Hit flag clears when winning run is scored off a No-Ball',
        ok,
        'status=completed, reason=target_reached, isFreeHit=false',
        `status=${st.status}, reason=${inn2.completionReason}, isFreeHit=${inn2.isFreeHit}`,
        'Completed innings never expose an active FREE HIT badge after target is reached.'
      )
    );
  }

  // 28. Mid-over bowler change does not award maiden & non-bowler over start attributes actual bowler
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', wicketType: 'retired_hurt' }, // Non-bowler event at over start
      { bowlerId: 'srk_10', runsOffBat: 0 }, // Bowler 1 starts over (3 balls)
      { bowlerId: 'srk_10', runsOffBat: 0 },
      { bowlerId: 'srk_10', runsOffBat: 0 },
      { bowlerId: 'srk_9', runsOffBat: 0 }, // Bowler 2 finishes over (3 balls, 0 runs)
      { bowlerId: 'srk_9', runsOffBat: 0 },
      { bowlerId: 'srk_9', runsOffBat: 0 },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const srk10 = st.bowlers.find((b) => b.playerId === 'srk_10')!;
    const srk9 = st.bowlers.find((b) => b.playerId === 'srk_9')!;
    const ok =
      st.overs[0].isComplete &&
      st.overs[0].bowlerId === 'srk_10' &&
      st.overs[0].isMaiden === false &&
      srk10.maidens === 0 &&
      srk9.maidens === 0;
    results.push(
      assertTest(
        't28',
        'Strike & Overs',
        'Mid-over bowler change prevents maiden credit & resolves over-start bowler',
        ok,
        'overBowler=srk_10, isMaiden=false, maidens=0/0',
        `overBowler=${st.overs[0].bowlerId}, isMaiden=${st.overs[0].isMaiden}, maidens=${srk10.maidens}/${srk9.maidens}`,
        'An over split across two bowlers cannot count as a maiden even with 0 runs conceded.'
      )
    );
  }

  // 29. DLS targetRuns alias, bowler quota cap & OverSummary requiredRunRateAtEnd
  {
    const cfg = createDefaultConfig({
      format: 'ODI',
      dlsOverride: { enabled: true, revisedOvers: 10, revisedTarget: 75, targetRuns: 75 },
    });
    const evs = buildEventsFromScript(cfg, [
      { innings: 1, bowlerId: 'srk_11', runsOffBat: 6 },
      ...Array.from({ length: 6 }, () => ({ innings: 2, bowlerId: 'mst_11', runsOffBat: 1 })),
    ]);
    const inn2 = computeMatchState(cfg, evs).inningsMap[2];
    const ok =
      inn2.target === 75 &&
      inn2.maxOversPerBowler === 2 &&
      inn2.overs[0].requiredRunRateAtEnd === inn2.requiredRunRate;
    results.push(
      assertTest(
        't29',
        'Formats & DLS',
        'DLS caps bowler quota cleanly and syncs OverSummary RRR with InningsState',
        ok,
        `target=75, maxOvBowler=2, ovRRR=${inn2.requiredRunRate}`,
        `target=${inn2.target}, maxOvBowler=${inn2.maxOversPerBowler}, ovRRR=${inn2.overs[0].requiredRunRateAtEnd}`,
        'Shortening a 50-over ODI chase to 10 overs scales max overs per bowler down to 2.'
      )
    );
  }

  // 30. Early Innings Close & Split-Points Tie Resolution (with Undo)
  {
    const cfg = createDefaultConfig({ format: 'CUSTOM', totalOvers: 2, maxOversPerBowler: 1 });
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: buildEventsFromScript(cfg, [
          { innings: 1, bowlerId: 'srk_11', runsOffBat: 4 },
          { innings: 2, bowlerId: 'mst_11', runsOffBat: 4 },
        ]),
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    h = matchReducer(h, { type: 'END_INNINGS_EARLY', inningsNumber: 1, reason: 'declared' });
    const afterDeclare = getComputedFromSnapshot(h.present);
    h = matchReducer(h, { type: 'END_INNINGS_EARLY', inningsNumber: 2, reason: 'declared' });
    h = matchReducer(h, { type: 'RESOLVE_TIE_SPLIT_POINTS' });
    const afterSplit = getComputedFromSnapshot(h.present);
    h = matchReducer(h, { type: 'UNDO' });
    const afterUndoSplit = getComputedFromSnapshot(h.present);
    const ok =
      afterDeclare.inningsMap[1].isComplete &&
      afterDeclare.inningsMap[1].completionReason === 'declared' &&
      afterSplit.status === 'tied' &&
      afterSplit.canStartSuperOver === false &&
      afterUndoSplit.canStartSuperOver === true;
    results.push(
      assertTest(
        't30',
        'Super Over',
        'Early innings close & tied split-points resolution are deterministic & undoable',
        ok,
        'inn1=declared, split=(tied,SO=false), undo=(SO=true)',
        `inn1=${afterDeclare.inningsMap[1].completionReason}, split=(${afterSplit.status},SO=${afterSplit.canStartSuperOver}), undo=(SO=${afterUndoSplit.canStartSuperOver})`,
        'Scorers can close an innings early or split points on a tie, and Undo reverses both cleanly.'
      )
    );
  }

  // 31. Tournament Head-to-Head tie-breaker when Points and NRR are identical
  {
    const trn = createTournament({
      name: 'H2H Tie Break Check',
      format: 'round_robin',
      matchFormat: 'CUSTOM',
      totalOvers: 1,
      maxOversPerBowler: 1,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND, TEAM_CAPETOWN],
    });
    // Build deterministic match results:
    // Every match scores exactly 10 vs 6 (or 6 vs 10) in 1.0 over so MST & SRK can finish equal on Points AND equal on NRR!
    // Make SRK beat MST head-to-head; MST beat AKA & CTC; SRK beat AKA and lose to CTC -> both MST & SRK have 4 pts (2W 1L) and identical 0.000? Let's make margins cancel evenly!
    // MST vs SRK: SRK beats MST 10-6 (+4 margin)
    // MST vs AKA: MST beats AKA 10-6 (+4 margin) -> MST net = 0.000 (2 pts)
    // SRK vs CTC: CTC beats SRK 10-6 (-4 margin) -> SRK net = 0.000 (2 pts)
    // AKA vs CTC: AKA beats CTC 10-6; MST vs CTC: abandoned NR; SRK vs AKA: abandoned NR -> wait: let's just have MST & SRK each have 1W 1L + 1NR = 3 pts, same NRR (+0.000), and SRK beat MST head-to-head!
    const scoreExact = (fCfg: NonNullable<typeof trn.fixtures[0]['config']>, winnerId: string) => {
      const loserId = winnerId === fCfg.teamA.id ? fCfg.teamB.id : fCfg.teamA.id;
      const winTeam = winnerId === fCfg.teamA.id ? fCfg.teamA : fCfg.teamB;
      const loseTeam = loserId === fCfg.teamA.id ? fCfg.teamA : fCfg.teamB;
      const modCfg = {
        ...fCfg,
        battingFirstTeamId: winTeam.id,
        tossWinnerTeamId: winTeam.id,
      };
      return {
        cfg: modCfg,
        evs: buildEventsFromScript(modCfg, [
          // Inn 1 (Winner): 10 runs in 1 over
          { innings: 1, bowlerId: loseTeam.players[10].id, runsOffBat: 6 },
          { innings: 1, bowlerId: loseTeam.players[10].id, runsOffBat: 4 },
          { innings: 1, bowlerId: loseTeam.players[10].id, runsOffBat: 0 },
          { innings: 1, bowlerId: loseTeam.players[10].id, runsOffBat: 0 },
          { innings: 1, bowlerId: loseTeam.players[10].id, runsOffBat: 0 },
          { innings: 1, bowlerId: loseTeam.players[10].id, runsOffBat: 0 },
          // Inn 2 (Loser): 6 runs in 1 over
          { innings: 2, bowlerId: winTeam.players[10].id, runsOffBat: 6 },
          { innings: 2, bowlerId: winTeam.players[10].id, runsOffBat: 0 },
          { innings: 2, bowlerId: winTeam.players[10].id, runsOffBat: 0 },
          { innings: 2, bowlerId: winTeam.players[10].id, runsOffBat: 0 },
          { innings: 2, bowlerId: winTeam.players[10].id, runsOffBat: 0 },
          { innings: 2, bowlerId: winTeam.players[10].id, runsOffBat: 0 },
        ]),
      };
    };

    const nextFixtures = trn.fixtures.map((f) => {
      if (!f.config || !f.teamAId || !f.teamBId) return f;
      const has = (a: string, b: string) =>
        (f.teamAId === a && f.teamBId === b) || (f.teamAId === b && f.teamBId === a);
      // Team_MST vs Team_SRK -> SRK wins 10-6
      if (has(TEAM_MELBOURNE.id, TEAM_SURREY.id)) {
        const res = scoreExact(f.config, TEAM_SURREY.id);
        return { ...f, config: res.cfg, events: res.evs, status: 'completed' as const };
      }
      // Team_MST vs Team_AKA -> MST wins 10-6 (MST now 1W 1L, 0.000 NRR)
      if (has(TEAM_MELBOURNE.id, TEAM_AUCKLAND.id)) {
        const res = scoreExact(f.config, TEAM_MELBOURNE.id);
        return { ...f, config: res.cfg, events: res.evs, status: 'completed' as const };
      }
      // Team_SRK vs Team_CTC -> CTC wins 10-6 (SRK now 1W 1L, 0.000 NRR)
      if (has(TEAM_SURREY.id, TEAM_CAPETOWN.id)) {
        const res = scoreExact(f.config, TEAM_CAPETOWN.id);
        return { ...f, config: res.cfg, events: res.evs, status: 'completed' as const };
      }
      // Leave MST-CTC & SRK-AKA as scheduled, AKA-CTC as NR (keep MST & SRK strictly tied on Pts=2, NRR=0.000, Wins=1)
      return f;
    });

    const resolved = resolveTournamentBrackets({ ...trn, fixtures: nextFixtures });
    const table = computePointsTable(resolved);
    const srkIdx = table.findIndex((r) => r.team.id === TEAM_SURREY.id);
    const mstIdx = table.findIndex((r) => r.team.id === TEAM_MELBOURNE.id);
    const ok =
      srkIdx !== -1 &&
      mstIdx !== -1 &&
      table[srkIdx].points === table[mstIdx].points &&
      table[srkIdx].nrr === table[mstIdx].nrr &&
      srkIdx < mstIdx;
    results.push(
      assertTest(
        't31',
        'Tournament & NRR',
        'Tournament standings break identical Points & NRR using Head-to-Head record',
        ok,
        'SRK ranked ahead of MST (equal Pts=2 & NRR=0.000, SRK won H2H)',
        `SRK rank #${srkIdx + 1} (${table[srkIdx]?.points}pts, NRR ${table[srkIdx]?.nrr}), MST rank #${mstIdx + 1} (${table[mstIdx]?.points}pts, NRR ${table[mstIdx]?.nrr})`,
        'Sorting strictly checks Points -> NRR -> Head-to-Head -> Total Wins.'
      )
    );
  }

  // 32. Insert Ball re-indexes over boundaries & flags consecutive-over rule warning
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    // Over 1: 6 legal dots by srk_11; Over 2 ball 1: 4 runs by srk_10
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_11', runsOffBat: 0 },
      { bowlerId: 'srk_10', runsOffBat: 4 },
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    // Insert a missed 1-run legal delivery by srk_11 at index 2 (0.3) -> pushes old 0.6 (srk_11) into 1.1!
    h = matchReducer(h, {
      type: 'INSERT_EVENT',
      innings: 1,
      insertAtInningsIndex: 2,
      payload: {
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
        bowlerId: 'srk_11',
        runsOffBat: 1,
        extraType: 'none',
        extraRuns: 0,
        wicketType: 'none',
      },
      recomputeDownstreamStrike: true,
    });
    const st = getComputedFromSnapshot(h.present).activeInnings;
    const hasConsecutiveWarning = st.validationWarnings.some((w) =>
      w.includes('bowled consecutive overs')
    );
    const ok =
      st.runs === 5 &&
      st.oversDisplay === '1.2' &&
      st.ballSummaries[2].overLabel === '0.3' &&
      st.ballSummaries[6].overLabel === '1.1' &&
      st.ballSummaries[7].overLabel === '1.2' &&
      hasConsecutiveWarning;
    results.push(
      assertTest(
        't32',
        'Undo & Edit',
        'Inserting a delivery mid-over re-indexes over slots and flags consecutive-over warnings',
        ok,
        'score=5, ov=1.2, slot6=1.1, slot7=1.2, warning=true',
        `score=${st.runs}, ov=${st.oversDisplay}, slot6=${st.ballSummaries[6]?.overLabel}, slot7=${st.ballSummaries[7]?.overLabel}, warning=${hasConsecutiveWarning}`,
        'Inserting a legal ball shifts downstream over labels and raises a rule warning if the old 0.6 bowler now starts over 2 consecutively.'
      )
    );
  }

  // 33. Moving a ball delivery position via EDIT_EVENT updates sequence & strike rotation
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 4 }, // 0.1 mst_1: 4
      { bowlerId: 'srk_11', runsOffBat: 1 }, // 0.2 mst_1: 1 (rotates to mst_2)
      { bowlerId: 'srk_11', runsOffBat: 6 }, // 0.3 mst_2: 6
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    // Move the single (evs[1]) to position 0 (before the 4 and 6)
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: evs[1].eventId,
      patch: {},
      moveToInningsIndex: 0,
      recomputeDownstreamStrike: true,
    });
    const st = getComputedFromSnapshot(h.present).activeInnings;
    const mst1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const mst2 = st.batters.find((b) => b.playerId === 'mst_2')!;
    const ok =
      st.runs === 11 &&
      st.ballSummaries[0].totalRunsAdded === 1 &&
      mst1.runs === 1 &&
      mst2.runs === 10;
    results.push(
      assertTest(
        't33',
        'Undo & Edit',
        'Moving ball delivery position replays strike rotation from earlier slot',
        ok,
        'ball0=1 run, mst_1=1, mst_2=10',
        `ball0=${st.ballSummaries[0]?.totalRunsAdded}, mst_1=${mst1.runs}, mst_2=${mst2.runs}`,
        'Moving the single to ball 0.1 puts mst_2 on strike for both the 4 and the 6.'
      )
    );
  }

  // 34. Adding & removing wicket on a past ball + All-Run 4 non-boundary flag
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 4 }, // 0.1
      { bowlerId: 'srk_11', runsOffBat: 2 }, // 0.2
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    // Edit ball 0.1 to All-Run 4 + Run Out of mst_1 (mst_3 enters)
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: evs[0].eventId,
      patch: {
        isAllRun: true,
        wicketType: 'run_out',
        dismissedPlayerId: 'mst_1',
        incomingBatterId: 'mst_3',
      },
      recomputeDownstreamStrike: true,
    });
    const afterWkt = getComputedFromSnapshot(h.present).activeInnings;
    const mst1After = afterWkt.batters.find((b) => b.playerId === 'mst_1')!;
    const mst3After = afterWkt.batters.find((b) => b.playerId === 'mst_3')!;

    // Remove the wicket again -> mst_1 returns to crease for 0.2
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: evs[0].eventId,
      patch: {
        wicketType: 'none',
        dismissedPlayerId: null,
      },
      recomputeDownstreamStrike: true,
    });
    const afterRemove = getComputedFromSnapshot(h.present).activeInnings;
    const mst1Restored = afterRemove.batters.find((b) => b.playerId === 'mst_1')!;
    const ok =
      afterWkt.wickets === 1 &&
      mst1After.fours === 0 &&
      mst1After.status === 'out' &&
      mst3After.runs === 2 &&
      afterRemove.wickets === 0 &&
      mst1Restored.runs === 6 &&
      mst1Restored.status === 'not_out';
    results.push(
      assertTest(
        't34',
        'Undo & Edit',
        'All-Run 4 excludes boundary count and adding/removing wicket replays batters cleanly',
        ok,
        'afterWkt=(wkts=1, mst_1.4s=0, mst_3=2), afterRemove=(wkts=0, mst_1=6*)',
        `afterWkt=(wkts=${afterWkt.wickets}, mst_1.4s=${mst1After.fours}, mst_3=${mst3After.runs}), afterRemove=(wkts=${afterRemove.wickets}, mst_1=${mst1Restored.runs})`,
        'Toggling All Run withholds boundary 4s/6s while adding or removing a wicket updates incoming batter stats downstream.'
      )
    );
  }

  // 35. Update team lineup preserves historical IDs while updating C/WK & order
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: buildEventsFromScript(cfg, [{ bowlerId: 'srk_11', runsOffBat: 1 }]),
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    const reordered = [...cfg.teamA.players];
    const p3 = reordered[2];
    const p4 = reordered[3];
    reordered[2] = p4;
    reordered[3] = p3;
    h = matchReducer(h, {
      type: 'UPDATE_TEAM_LINEUP',
      teamId: cfg.teamA.id,
      players: reordered,
      captainId: 'mst_2',
      wicketkeeperId: 'mst_3',
    });
    const updatedCfg = h.present.config;
    const st = getComputedFromSnapshot(h.present).activeInnings;
    const ok =
      updatedCfg.teamA.captainId === 'mst_2' &&
      updatedCfg.teamA.wicketkeeperId === 'mst_3' &&
      updatedCfg.teamA.players[2].id === p4.id &&
      st.runs === 1;
    results.push(
      assertTest(
        't35',
        'Strike & Overs',
        'Updating team lineup updates Captain, WK & batting order without losing match events',
        ok,
        `C=mst_2, WK=mst_3, #3=${p4.id}, runs=1`,
        `C=${updatedCfg.teamA.captainId}, WK=${updatedCfg.teamA.wicketkeeperId}, #3=${updatedCfg.teamA.players[2].id}, runs=${st.runs}`,
        'Lineup edits re-tag Captain/WK and re-order batting lineup while preserving all recorded events.'
      )
    );
  }

  // 36. Custom Wide & No-Ball values (2 runs) preserve strike on standard wide and charge NB penalty accurately
  {
    const cfg = createDefaultConfig({
      format: 'T20',
      rules: { wideValue: 2, noballValue: 2, rebowlWides: true, rebowlNoballs: true },
    });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'wide', extraRuns: 2 }, // 2Wd, no strike change
      { bowlerId: 'srk_11', extraType: 'noball', extraRuns: 2, runsOffBat: 4 }, // 2NB+4 = 6
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const mst1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const ok =
      st.runs === 8 &&
      st.extras.wides === 2 &&
      st.extras.noballs === 2 &&
      st.extras.total === 4 &&
      mst1.runs === 4 &&
      st.legalBalls === 0;
    results.push(
      assertTest(
        't36',
        'Match Rules',
        'Custom Wide and No-Ball penalty values charge extras and preserve strike properly',
        ok,
        'runs=8, wides=2, noballs=2, mst_1=4, legalBalls=0',
        `runs=${st.runs}, wides=${st.extras.wides}, noballs=${st.extras.noballs}, mst_1=${mst1.runs}, legalBalls=${st.legalBalls}`,
        'Setting wideValue=2 and noballValue=2 awards 2 penalty runs each without mis-rotating strike.'
      )
    );
  }

  // 37. Re-bowl Wides/No-Balls disabled counts extras as legal balls in overs
  {
    const cfg = createDefaultConfig({
      format: 'T20',
      rules: { rebowlWides: false, rebowlNoballs: false },
    });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'wide', extraRuns: 1 },
      { bowlerId: 'srk_11', extraType: 'noball', extraRuns: 1, runsOffBat: 1 },
    ]);
    const st = computeMatchState(cfg, evs).activeInnings;
    const ok = st.legalBalls === 2 && st.oversDisplay === '0.2' && st.runs === 3;
    results.push(
      assertTest(
        't37',
        'Match Rules',
        'Disabling Re-bowl Wides & No-Balls counts those deliveries toward legal balls',
        ok,
        'legalBalls=2, ov=0.2, runs=3',
        `legalBalls=${st.legalBalls}, ov=${st.oversDisplay}, runs=${st.runs}`,
        'When rebowlWides and rebowlNoballs are false, deliveries advance the over ball counter.'
      )
    );
  }

  // 38. Disabling Super Over suppresses canStartSuperOver on tied matches
  {
    const cfg = createDefaultConfig({
      format: 'CUSTOM',
      totalOvers: 1,
      rules: { superOverEnabled: false },
    });
    const evs = [
      ...buildEventsFromScript(cfg, [
        { innings: 1, bowlerId: 'srk_11', runsOffBat: 1 },
        { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
        { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
        { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
        { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
        { innings: 1, bowlerId: 'srk_11', runsOffBat: 0 },
      ]),
      ...buildEventsFromScript(cfg, [
        { innings: 2, bowlerId: 'mst_11', runsOffBat: 1 },
        { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
        { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
        { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
        { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
        { innings: 2, bowlerId: 'mst_11', runsOffBat: 0 },
      ]),
    ];
    const match = computeMatchState(cfg, evs);
    const ok = match.status === 'tied' && !match.canStartSuperOver && match.canSplitTiePoints;
    results.push(
      assertTest(
        't38',
        'Match Rules',
        'Super Over toggle off disables Super Over launch on a tied match',
        ok,
        'status=tied, canStartSuperOver=false, canSplitTiePoints=true',
        `status=${match.status}, canStartSuperOver=${match.canStartSuperOver}, canSplitTiePoints=${match.canSplitTiePoints}`,
        'Matches configured without Super Over resolve tied scores directly via split points.'
      )
    );
  }

  // 39. Inserting & editing a No-Ball propagates & clears downstream Free Hit state
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 1 }, // 0.1
      { bowlerId: 'srk_11', runsOffBat: 0 }, // 0.2
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    // Insert a No-Ball at index 1 (between 0.1 and old 0.2) -> old 0.2 becomes Free Hit!
    h = matchReducer(h, {
      type: 'INSERT_EVENT',
      innings: 1,
      insertAtInningsIndex: 1,
      payload: {
        strikerId: 'mst_2',
        nonStrikerId: 'mst_1',
        bowlerId: 'srk_11',
        runsOffBat: 0,
        extraType: 'noball',
        extraRuns: 1,
        wicketType: 'none',
      },
      recomputeDownstreamStrike: true,
    });
    const afterInsert = getComputedFromSnapshot(h.present).activeInnings;
    const insertedId = h.present.events[1].eventId;
    // Edit inserted No-Ball to legal dot ball -> downstream Free Hit clears
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: insertedId,
      patch: { extraType: 'none', extraRuns: 0, runsOffBat: 0 },
      recomputeDownstreamStrike: true,
    });
    const afterEdit = getComputedFromSnapshot(h.present).activeInnings;
    const ok =
      afterInsert.ballSummaries[2].wasFreeHit === true &&
      afterInsert.oversDisplay === '0.2' &&
      afterEdit.ballSummaries[2].wasFreeHit === false &&
      afterEdit.oversDisplay === '0.3';
    results.push(
      assertTest(
        't39',
        'Undo & Edit',
        'Inserting or editing a No-Ball updates downstream Free Hit & ball indexing',
        ok,
        'afterInsert=(wasFH=true, ov=0.2), afterEdit=(wasFH=false, ov=0.3)',
        `afterInsert=(wasFH=${afterInsert.ballSummaries[2]?.wasFreeHit}, ov=${afterInsert.oversDisplay}), afterEdit=(wasFH=${afterEdit.ballSummaries[2]?.wasFreeHit}, ov=${afterEdit.oversDisplay})`,
        'Replay propagates Free Hit flags and legal ball indices whenever a No-Ball is inserted or changed.'
      )
    );
  }

  // 40. Deleting a wicket delivery restores batter, clears FOW, and merges partnership
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', runsOffBat: 4 },
      { bowlerId: 'srk_11', wicketType: 'bowled' }, // mst_1 out
      { bowlerId: 'srk_11', runsOffBat: 6 }, // mst_3 faces
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    h = matchReducer(h, {
      type: 'DELETE_EVENT',
      eventId: evs[1].eventId,
      recomputeDownstreamStrike: true,
    });
    const st = getComputedFromSnapshot(h.present).activeInnings;
    const mst1 = st.batters.find((b) => b.playerId === 'mst_1')!;
    const mst3 = st.batters.find((b) => b.playerId === 'mst_3')!;
    const ok =
      st.wickets === 0 &&
      st.fallOfWickets.length === 0 &&
      st.partnerships.length === 1 &&
      st.partnerships[0].runs === 10 &&
      mst1.status === 'not_out' &&
      mst1.runs === 10 &&
      mst3.didBat === false;
    results.push(
      assertTest(
        't40',
        'Undo & Edit',
        'Deleting a wicket delivery restores batter crease state, clears FOW & merges partnership',
        ok,
        'wkts=0, FOW=0, pship=10, mst_1=10*, mst_3.didBat=false',
        `wkts=${st.wickets}, FOW=${st.fallOfWickets.length}, pship=${st.partnerships[0]?.runs}, mst_1=${mst1.runs}(${mst1.status}), mst_3.didBat=${mst3.didBat}`,
        'Removing a wicket event replays subsequent deliveries back onto the surviving opening pair.'
      )
    );
  }

  // 41. Editing a ball in a tournament fixture updates points & NRR dynamically
  {
    const trn = createTournament({
      name: 'Timeline Sync Check',
      format: 'round_robin',
      matchFormat: 'CUSTOM',
      totalOvers: 1,
      maxOversPerBowler: 1,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND],
    });
    const fix = trn.fixtures.find(
      (f) =>
        (f.teamAId === TEAM_MELBOURNE.id && f.teamBId === TEAM_SURREY.id) ||
        (f.teamAId === TEAM_SURREY.id && f.teamBId === TEAM_MELBOURNE.id)
    )!;
    const cfg = {
      ...fix.config!,
      teamA: TEAM_MELBOURNE,
      teamB: TEAM_SURREY,
      battingFirstTeamId: TEAM_MELBOURNE.id,
    };
    const evs = buildEventsFromScript(cfg, [
      ...Array.from({ length: 6 }, () => ({ innings: 1, bowlerId: 'srk_11', runsOffBat: 1 })), // MST = 6
      ...Array.from({ length: 6 }, () => ({ innings: 2, bowlerId: 'mst_11', runsOffBat: 0 })), // SRK = 0
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 2,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    // Edit SRK's 2nd innings ball 0.1 from 0 -> 6 runs and ball 0.2 from 0 -> 1 run so SRK wins!
    const inn2Ev0 = h.present.events[6].eventId;
    const inn2Ev1 = h.present.events[7].eventId;
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: inn2Ev0,
      patch: { runsOffBat: 6 },
      recomputeDownstreamStrike: true,
    });
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: inn2Ev1,
      patch: { runsOffBat: 1 },
      recomputeDownstreamStrike: true,
    });
    const syncedTrn = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) =>
        f.id === fix.id ? { ...f, config: h.present.config, events: h.present.events, status: 'live' } : f
      ),
    });
    const table = computePointsTable(syncedTrn);
    const srkRow = table.find((r) => r.team.id === TEAM_SURREY.id)!;
    const mstRow = table.find((r) => r.team.id === TEAM_MELBOURNE.id)!;
    const ok = srkRow.points === 2 && srkRow.won === 1 && mstRow.points === 0 && srkRow.nrr > 0;
    results.push(
      assertTest(
        't41',
        'Tournament & NRR',
        'Editing past balls in a tournament fixture recomputes points & NRR standings',
        ok,
        'SRK pts=2 won=1 NRR>0, MST pts=0',
        `SRK pts=${srkRow.points} won=${srkRow.won} NRR=${srkRow.nrr}, MST pts=${mstRow.points}`,
        'Tournament standings re-evaluate directly from edited immutable fixture event logs.'
      )
    );
  }

  // 42. Undoing FINISH_MATCH('no_result') restores live tournament fixture status
  {
    const trn = createTournament({
      name: 'No Result Undo Check',
      format: 'round_robin',
      matchFormat: 'CUSTOM',
      totalOvers: 1,
      maxOversPerBowler: 1,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND],
    });
    const fix = trn.fixtures[0];
    const cfg = fix.config!;
    const evs = buildEventsFromScript(cfg, [
      { innings: 1, bowlerId: cfg.teamB.players[10].id, runsOffBat: 4 },
    ]);
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: evs,
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    h = matchReducer(h, { type: 'FINISH_MATCH', outcome: 'no_result', reasonText: 'Rain' });
    const afterFinish = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) =>
        f.id === fix.id
          ? {
              ...f,
              status:
                h.present.config.matchEndOverride?.status === 'no_result'
                  ? ('no_result' as const)
                  : ('live' as const),
              config: h.present.config,
              events: h.present.events,
            }
          : f
      ),
    });
    h = matchReducer(h, { type: 'UNDO' });
    const afterUndo = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) =>
        f.id === fix.id
          ? {
              ...f,
              status:
                h.present.config.matchEndOverride?.status === 'no_result'
                  ? ('no_result' as const)
                  : ('live' as const),
              config: h.present.config,
              events: h.present.events,
            }
          : f
      ),
    });
    const finishedFix = afterFinish.fixtures.find((f) => f.id === fix.id)!;
    const undoneFix = afterUndo.fixtures.find((f) => f.id === fix.id)!;
    const ok = finishedFix.status === 'no_result' && undoneFix.status === 'live';
    results.push(
      assertTest(
        't42',
        'Tournament & NRR',
        'Undoing No Result finish restores live tournament fixture status',
        ok,
        'finished=no_result, undone=live',
        `finished=${finishedFix.status}, undone=${undoneFix.status}`,
        'Clearing matchEndOverride via Undo restores fixture status to live in tournament brackets.'
      )
    );
  }

  // 43. Wicket off Wide (Stumped & Run Out + Wide + Ran)
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const baseInn = computeMatchState(cfg, []).activeInnings;
    const vBowledWide = validateDeliveryEvent(
      {
        extraType: 'wide',
        extraRuns: 1,
        runsOffBat: 0,
        wicketType: 'bowled',
        dismissedPlayerId: 'mst_1',
        fielderId: null,
        bowlerId: 'srk_11',
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
      },
      baseInn
    );
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', extraType: 'wide', extraRuns: 1, wicketType: 'stumped', fielderId: 'srk_5' },
      { bowlerId: 'srk_11', extraType: 'wide', extraRuns: 2, wicketType: 'run_out', fielderId: 'srk_2', dismissedEnd: 'non_striker' },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    const bw = inn.bowlers.find((b) => b.playerId === 'srk_11')!;
    const mst1 = inn.batters.find((b) => b.playerId === 'mst_1')!;
    const ok =
      !vBowledWide.valid &&
      inn.wickets === 2 &&
      inn.legalBalls === 0 &&
      inn.runs === 3 &&
      bw.wickets === 1 &&
      mst1.dismissalText.startsWith('st †');
    results.push(
      assertTest(
        't43',
        'Dismissals',
        'Wickets off Wide (Stumped & Run Out) credit extras, wickets, and preserve legal ball count',
        ok,
        'bowledOnWide=false, wkts=2, legalBalls=0, runs=3, bwWkt=1, st †...',
        `bowledOnWide=${vBowledWide.valid}, wkts=${inn.wickets}, legalBalls=${inn.legalBalls}, runs=${inn.runs}, bwWkt=${bw.wickets}, text=${mst1.dismissalText}`,
        'Stumped off a Wide credits the bowler without consuming a legal ball; Run Out off a Wide adds ran extras cleanly.'
      )
    );
  }

  // 44. Caught & Bowled, Substitute Fielder, and Retired formats
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      { bowlerId: 'srk_11', wicketType: 'caught', fielderId: 'srk_11' }, // c & b
      { bowlerId: 'srk_11', wicketType: 'caught', fielderId: '__sub__' }, // c sub b
      { bowlerId: 'srk_11', wicketType: 'run_out', fielderId: '__sub__' }, // run out (sub)
      { bowlerId: 'srk_11', wicketType: 'retired_hurt' }, // retd hurt
      { bowlerId: 'srk_11', wicketType: 'retired_out' }, // retd out
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    const b1 = inn.batters.find((b) => b.playerId === 'mst_1')!;
    const b3 = inn.batters.find((b) => b.playerId === 'mst_3')!;
    const b4 = inn.batters.find((b) => b.playerId === 'mst_4')!;
    const b5 = inn.batters.find((b) => b.playerId === 'mst_5')!;
    const b6 = inn.batters.find((b) => b.playerId === 'mst_6')!;
    const ok =
      b1.dismissalText.startsWith('c & b ') &&
      b3.dismissalText.startsWith('c sub b ') &&
      b4.dismissalText === 'run out (sub)' &&
      b5.dismissalText === 'retd hurt' &&
      b6.dismissalText === 'retd out' &&
      inn.wickets === 4;
    results.push(
      assertTest(
        't44',
        'Dismissals',
        'Formats Caught & Bowled, Substitute Fielder, and Retired Hurt/Out strings accurately',
        ok,
        'c & b / c sub b / run out (sub) / retd hurt / retd out, wkts=4',
        `${b1.dismissalText} | ${b3.dismissalText} | ${b4.dismissalText} | ${b5.dismissalText} | ${b6.dismissalText} | wkts=${inn.wickets}`,
        'Standard cricket dismissal annotations render consistently on scorecard and FOW logs.'
      )
    );
  }

  // 45. Obstructing the Field with completed runs and crossing places incoming batter cleanly
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    const evs = buildEventsFromScript(cfg, [
      {
        bowlerId: 'srk_11',
        runsOffBat: 1,
        wicketType: 'obstructing_field',
        dismissedEnd: 'non_striker',
        crossingsCompleted: true,
      },
    ]);
    const inn = computeMatchState(cfg, evs).activeInnings;
    const bw = inn.bowlers.find((b) => b.playerId === 'srk_11')!;
    const ok =
      inn.wickets === 1 &&
      bw.wickets === 0 &&
      inn.runs === 1 &&
      inn.strikerId === 'mst_3' &&
      inn.nonStrikerId === 'mst_1';
    results.push(
      assertTest(
        't45',
        'Dismissals',
        'Obstructing the Field with crossing places incoming batter at the vacated end',
        ok,
        'wkts=1, bwWkt=0, runs=1, striker=mst_3, nonStriker=mst_1',
        `wkts=${inn.wickets}, bwWkt=${bw.wickets}, runs=${inn.runs}, striker=${inn.strikerId}, nonStriker=${inn.nonStrikerId}`,
        'When batters cross before Obstructing the Field on the non-striker, incoming batter takes the vacated striker end.'
      )
    );
  }

  // 46. ADD_SQUAD_PLAYER + Final Wicket All-Out + Undo restores crease state
  {
    const baseCfg = createDefaultConfig({
      format: 'CUSTOM',
      totalOvers: 5,
      teamA: {
        ...TEAM_MELBOURNE,
        players: TEAM_MELBOURNE.players.slice(0, 3), // 3 players => maxWickets = 2
      },
    });
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: baseCfg,
        events: [],
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    h = matchReducer(h, {
      type: 'ADD_SQUAD_PLAYER',
      teamId: TEAM_MELBOURNE.id,
      player: { id: 'mst_qa_4', name: 'Alex Turner', shortName: 'A. Turner', role: 'batter', battingStyle: 'RHB' },
    });
    // Now 4 players -> maxWickets = 3
    h = matchReducer(h, {
      type: 'RECORD_DELIVERY',
      payload: {
        innings: 1,
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
        bowlerId: 'srk_11',
        runsOffBat: 0,
        extraType: 'none',
        extraRuns: 0,
        wicketType: 'bowled',
        dismissedPlayerId: 'mst_1',
        incomingBatterId: 'mst_qa_4',
      },
    });
    const afterFirst = getComputedFromSnapshot(h.present).activeInnings;
    h = matchReducer(h, {
      type: 'RECORD_DELIVERY',
      payload: {
        innings: 1,
        strikerId: 'mst_qa_4',
        nonStrikerId: 'mst_2',
        bowlerId: 'srk_11',
        runsOffBat: 0,
        extraType: 'none',
        extraRuns: 0,
        wicketType: 'lbw',
        dismissedPlayerId: 'mst_qa_4',
      },
    });
    h = matchReducer(h, {
      type: 'RECORD_DELIVERY',
      payload: {
        innings: 1,
        strikerId: 'mst_3',
        nonStrikerId: 'mst_2',
        bowlerId: 'srk_11',
        runsOffBat: 0,
        extraType: 'none',
        extraRuns: 0,
        wicketType: 'bowled',
        dismissedPlayerId: 'mst_3',
      },
    });
    const afterAllOut = getComputedFromSnapshot(h.present).activeInnings;
    h = matchReducer(h, { type: 'UNDO' });
    const afterUndo = getComputedFromSnapshot(h.present).activeInnings;
    const ok =
      afterFirst.strikerId === 'mst_qa_4' &&
      afterAllOut.isComplete === true &&
      afterAllOut.completionReason === 'all_out' &&
      afterUndo.isComplete === false &&
      afterUndo.wickets === 2 &&
      afterUndo.strikerId === 'mst_3';
    results.push(
      assertTest(
        't46',
        'Dismissals',
        'Quick-add incoming batter, All-Out auto-close, and Undo restore crease state',
        ok,
        'first=mst_qa_4, allOut=true(all_out), undo=(complete=false, wkts=2, striker=mst_3)',
        `first=${afterFirst.strikerId}, allOut=${afterAllOut.isComplete}(${afterAllOut.completionReason}), undo=(complete=${afterUndo.isComplete}, wkts=${afterUndo.wickets}, striker=${afterUndo.strikerId})`,
        'Quick-added players immediately enter the squad, final wicket closes innings, and Undo cleanly restores the dismissed batter.'
      )
    );
  }

  // 47. DISCARD_MATCH purges match events, undo/redo stacks, and resets matchId to match_initial
  {
    const cfg = createDefaultConfig({ matchId: 'match_to_discard', format: 'T20' });
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: [],
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };
    h = matchReducer(h, {
      type: 'RECORD_DELIVERY',
      payload: {
        innings: 1,
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
        bowlerId: 'srk_11',
        runsOffBat: 4,
        extraType: 'none',
        extraRuns: 0,
        wicketType: 'none',
      },
    });
    h = matchReducer(h, {
      type: 'RECORD_DELIVERY',
      payload: {
        innings: 1,
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
        bowlerId: 'srk_11',
        runsOffBat: 1,
        extraType: 'none',
        extraRuns: 0,
        wicketType: 'none',
      },
    });
    h = matchReducer(h, { type: 'UNDO' });
    h = matchReducer(h, { type: 'DISCARD_MATCH', matchId: 'match_to_discard' });
    const afterDiscardUndo = matchReducer(h, { type: 'UNDO' });
    const ok =
      h.present.config.matchId === 'match_initial' &&
      h.present.events.length === 0 &&
      h.past.length === 0 &&
      h.future.length === 0 &&
      afterDiscardUndo.present.events.length === 0;
    results.push(
      assertTest(
        't47',
        'Undo & Edit',
        'DISCARD_MATCH purges ball log, undo/redo history, and prevents phantom undo resurrection',
        ok,
        'matchId=match_initial, events=0, past=0, future=0',
        `matchId=${h.present.config.matchId}, events=${h.present.events.length}, past=${h.past.length}, future=${h.future.length}`,
        'Deleting an active match clears its entire history stack so Undo cannot restore the deleted match.'
      )
    );
  }

  // 48. removeOrResetTournamentFixture resets completed league fixture, recomputes NRR/Leaderboards, and removes isCustom fixtures
  {
    let trn = createTournament({
      name: 'Delete Cascade League',
      format: 'round_robin',
      matchFormat: 'CUSTOM',
      totalOvers: 1,
      maxOversPerBowler: 1,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND],
    });
    const fix0 = trn.fixtures[0];
    const cfg0 = fix0.config!;
    const inn1Bowler = cfg0.teamB.players[10].id;
    const inn2Bowler = cfg0.teamA.players[10].id;
    const evs0 = buildEventsFromScript(cfg0, [
      { innings: 1, bowlerId: inn1Bowler, runsOffBat: 6 },
      { innings: 1, bowlerId: inn1Bowler, runsOffBat: 6 },
      { innings: 1, bowlerId: inn1Bowler, runsOffBat: 0 },
      { innings: 1, bowlerId: inn1Bowler, runsOffBat: 0 },
      { innings: 1, bowlerId: inn1Bowler, runsOffBat: 0 },
      { innings: 1, bowlerId: inn1Bowler, runsOffBat: 0 },
      { innings: 2, bowlerId: inn2Bowler, runsOffBat: 1 },
      { innings: 2, bowlerId: inn2Bowler, runsOffBat: 0 },
      { innings: 2, bowlerId: inn2Bowler, runsOffBat: 0 },
      { innings: 2, bowlerId: inn2Bowler, runsOffBat: 0 },
      { innings: 2, bowlerId: inn2Bowler, runsOffBat: 0 },
      { innings: 2, bowlerId: inn2Bowler, runsOffBat: 0 },
    ]);
    const customFix = {
      ...fix0,
      id: 'fix_custom_extra',
      matchNumber: 99,
      label: 'Custom Friendly',
      isCustom: true,
      events: [],
      status: 'scheduled' as const,
    };
    trn = resolveTournamentBrackets({
      ...trn,
      fixtures: [
        ...trn.fixtures.map((f) =>
          f.id === fix0.id ? { ...f, events: evs0 } : f
        ),
        customFix,
      ],
    });
    const tableBefore = computePointsTable(trn, 'ALL');
    const leadersBefore = computeTournamentLeaderboards(trn);
    const playedBefore = tableBefore.reduce((acc, r) => acc + r.played, 0);

    // First remove custom fixture completely
    const afterCustomDelete = removeOrResetTournamentFixture(trn, 'fix_custom_extra');
    // Then reset played league fixture
    const afterPlayedReset = removeOrResetTournamentFixture(afterCustomDelete.tournament, fix0.id);
    const resetFix = afterPlayedReset.tournament.fixtures.find((f) => f.id === fix0.id)!;
    const tableAfter = computePointsTable(afterPlayedReset.tournament, 'ALL');
    const leadersAfter = computeTournamentLeaderboards(afterPlayedReset.tournament);
    const playedAfter = tableAfter.reduce((acc, r) => acc + r.played, 0);

    const ok =
      afterCustomDelete.removedFixture === true &&
      !afterCustomDelete.tournament.fixtures.some((f) => f.id === 'fix_custom_extra') &&
      afterPlayedReset.removedFixture === false &&
      resetFix.status === 'scheduled' &&
      resetFix.events.length === 0 &&
      resetFix.winnerTeamId === null &&
      playedBefore === 2 &&
      playedAfter === 0 &&
      leadersBefore.mostRuns.length > 0 &&
      leadersAfter.mostRuns.length === 0;

    results.push(
      assertTest(
        't48',
        'Tournament & NRR',
        'removeOrResetTournamentFixture removes custom fixtures and resets played fixtures with NRR & leaderboard cascade',
        ok,
        'customRemoved=true, resetStatus=scheduled, played: 2->0, mostRuns: >0 -> 0',
        `customRemoved=${afterCustomDelete.removedFixture}, resetStatus=${resetFix.status}, played:${playedBefore}->${playedAfter}, mostRuns:${leadersBefore.mostRuns.length}->${leadersAfter.mostRuns.length}`,
        'Deleting a custom fixture deletes it from schedule; deleting a played league fixture resets it to Upcoming and clears points/NRR/leaders.'
      )
    );
  }

  // 49. Upstream knockout deletion clears unstarted downstream slots and warns started downstream matches
  {
    let trn = createTournament({
      name: 'Knockout Cascade Cup',
      format: 'group_knockout',
      matchFormat: 'CUSTOM',
      totalOvers: 1,
      maxOversPerBowler: 1,
      doubleRoundRobin: false,
      teams: [TEAM_MELBOURNE, TEAM_SURREY, TEAM_AUCKLAND, TEAM_CAPETOWN],
    });
    // Complete all group matches quickly (teamA wins each 1-over match)
    trn = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) => {
        if ((f.stage === 'group_a' || f.stage === 'group_b') && f.config) {
          const b1 = f.config.teamB.players[10].id;
          const b2 = f.config.teamA.players[10].id;
          return {
            ...f,
            events: buildEventsFromScript(f.config, [
              { innings: 1, bowlerId: b1, runsOffBat: 6 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
            ]),
          };
        }
        return f;
      }),
    });

    // Complete Semi-Final 1 & Semi-Final 2 so Final gets populated
    trn = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) => {
        if ((f.stage === 'semi_1' || f.stage === 'semi_2') && f.config) {
          const b1 = f.config.teamB.players[10].id;
          const b2 = f.config.teamA.players[10].id;
          return {
            ...f,
            events: buildEventsFromScript(f.config, [
              { innings: 1, bowlerId: b1, runsOffBat: 4 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 1, bowlerId: b1, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
              { innings: 2, bowlerId: b2, runsOffBat: 0 },
            ]),
          };
        }
        return f;
      }),
    });

    const sf1 = trn.fixtures.find((f) => f.stage === 'semi_1')!;
    const sf2 = trn.fixtures.find((f) => f.stage === 'semi_2')!;
    const finalBefore = trn.fixtures.find((f) => f.stage === 'final')!;

    // Scenario A: Final has not started -> removing SF1 clears SF1 slot (teamAId=null) while preserving SF2 winner, and removing SF2 clears both to null (TBD)
    const afterSf1Delete = removeOrResetTournamentFixture(trn, sf1.id).tournament;
    const finalAfterSf1 = afterSf1Delete.fixtures.find((f) => f.stage === 'final')!;
    const afterBothDelete = removeOrResetTournamentFixture(afterSf1Delete, sf2.id).tournament;
    const finalAfterBoth = afterBothDelete.fixtures.find((f) => f.stage === 'final')!;

    // Scenario B: Final already has 1 ball recorded -> removing SF1 preserves Final but sets progressionWarning
    const trnWithStartedFinal = resolveTournamentBrackets({
      ...trn,
      fixtures: trn.fixtures.map((f) =>
        f.stage === 'final' && f.config
          ? {
              ...f,
              events: buildEventsFromScript(f.config, [
                { innings: 1, bowlerId: f.config.teamB.players[10].id, runsOffBat: 4 },
              ]),
            }
          : f
      ),
    });
    const afterSf1DeleteWarn = removeOrResetTournamentFixture(trnWithStartedFinal, sf1.id).tournament;
    const finalStartedAfter = afterSf1DeleteWarn.fixtures.find((f) => f.stage === 'final')!;

    const ok =
      Boolean(finalBefore.teamAId && finalBefore.teamBId) &&
      finalAfterSf1.teamAId === null &&
      finalAfterSf1.teamBId === sf2.winnerTeamId &&
      finalAfterBoth.teamAId === null &&
      finalAfterBoth.teamBId === null &&
      finalAfterBoth.status === 'scheduled' &&
      finalStartedAfter.events.length === 1 &&
      Boolean(finalStartedAfter.progressionWarning);

    results.push(
      assertTest(
        't49',
        'Tournament & NRR',
        'Removing an upstream knockout result clears unstarted downstream slots and flags started downstream finals',
        ok,
        `before=2 teams, afterSf1=(null,${sf2.winnerTeamId}), afterBoth=(null,null), startedAfter=warning+1 event`,
        `before=(${finalBefore.teamAId},${finalBefore.teamBId}), afterSf1=(${finalAfterSf1.teamAId},${finalAfterSf1.teamBId}), afterBoth=(${finalAfterBoth.teamAId},${finalAfterBoth.teamBId}), warn=${Boolean(finalStartedAfter.progressionWarning)}`,
        'Cascading knockout deletion safely reverts unstarted downstream slots to TBD and warns if a downstream match already started.'
      )
    );
  }

  // 50. Wagon Wheel shotZone, shotDistance & boundaryType persist across Record, Undo/Redo, and Edit Ball
  {
    const cfg = createDefaultConfig({ format: 'T20' });
    let h: MatchHistoryState = {
      past: [],
      present: {
        config: cfg,
        events: [],
        activeInningsOverride: 1,
        pendingStrikerId: null,
        pendingNonStrikerId: null,
        pendingBowlerId: null,
      },
      future: [],
      lastActionLabel: 'init',
    };

    h = matchReducer(h, {
      type: 'RECORD_DELIVERY',
      payload: {
        innings: 1,
        strikerId: 'mst_1',
        nonStrikerId: 'mst_2',
        bowlerId: 'srk_11',
        runsOffBat: 6,
        extraType: 'none',
        extraRuns: 0,
        wicketType: 'none',
        shotZone: 'long_on',
        shotDistance: 'maximum',
        boundaryType: 'six',
      },
    });
    const recordedEv = h.present.events[0];
    h = matchReducer(h, { type: 'UNDO' });
    const afterUndoCount = h.present.events.length;
    h = matchReducer(h, { type: 'REDO' });
    const redoneEv = h.present.events[0];

    // Edit shotZone to cover & then clear shotZone to null
    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: redoneEv.eventId,
      patch: {
        shotZone: 'cover',
        shotDistance: 'boundary',
        boundaryType: 'four',
        runsOffBat: 4,
      },
      recomputeDownstreamStrike: true,
    });
    const editedEv = h.present.events[0];

    h = matchReducer(h, {
      type: 'EDIT_EVENT',
      eventId: redoneEv.eventId,
      patch: { shotZone: null },
      recomputeDownstreamStrike: true,
    });
    const clearedEv = h.present.events[0];

    const ok =
      recordedEv.shotZone === 'long_on' &&
      recordedEv.shotDistance === 'maximum' &&
      recordedEv.boundaryType === 'six' &&
      afterUndoCount === 0 &&
      redoneEv.shotZone === 'long_on' &&
      editedEv.shotZone === 'cover' &&
      editedEv.boundaryType === 'four' &&
      clearedEv.shotZone === null &&
      clearedEv.shotDistance === undefined &&
      clearedEv.boundaryType === undefined;

    results.push(
      assertTest(
        't50',
        'Undo & Edit',
        'Wagon wheel shotZone, shotDistance & boundaryType persist cleanly through Record, Undo/Redo, and Edit Ball',
        ok,
        'rec=(long_on,maximum,six), undo=0, redo=long_on, edit=cover, cleared=null',
        `rec=(${recordedEv.shotZone},${recordedEv.shotDistance},${recordedEv.boundaryType}), undo=${afterUndoCount}, redo=${redoneEv?.shotZone}, edit=${editedEv.shotZone}, cleared=${clearedEv.shotZone}`,
        'Optional shot coordinates travel inside immutable DeliveryEvents and support full Undo, Redo, edit, and clear.'
      )
    );
  }

  // 51. Wagon wheel handedness detection and legacy-to-8-zone canonical mapping
  {
    const ok =
      isLeftHandedBatter('LHB') === true &&
      isLeftHandedBatter('Left-Handed') === true &&
      isLeftHandedBatter('RHB') === false &&
      getWagonWheelZoneForShotZone('extra_cover') === 'cover' &&
      getWagonWheelZoneForShotZone('point') === 'cover' &&
      getWagonWheelZoneForShotZone('mid_off') === 'long_off' &&
      getWagonWheelZoneForShotZone('mid_on') === 'long_on' &&
      getWagonWheelZoneForShotZone('straight') === 'straight';

    results.push(
      assertTest(
        't51',
        'Formats & DLS',
        'Wagon wheel resolves LHB/RHB crease orientation and maps legacy sectors cleanly into 8 canonical zones',
        ok,
        'LHB=true, RHB=false, legacy mapped to 8 sectors',
        `LHB=${isLeftHandedBatter('LHB')}, RHB=${isLeftHandedBatter('RHB')}, extra_cover->${getWagonWheelZoneForShotZone('extra_cover')}`,
        'Existing events with legacy shotZone tags aggregate seamlessly alongside the 8-zone picker.'
      )
    );
  }

  return results;
}
