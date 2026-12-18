import { computeMatchState } from '../engine/cricketEngine';
import { DISMISSAL_META } from '../engine/formats';
import { buildEventsFromScript, createDefaultConfig } from '../engine/seed';
import { ComputedMatchState, DeliveryEvent, MatchConfig } from '../engine/types';
import { BrandSettings, DEFAULT_BRAND_SETTINGS } from './brandSettings';

export type ObsGraphicMode = 'lower-third' | 'scorecard' | 'graphs' | 'hidden';
export type ObsGraphTab = 'worm' | 'manhattan' | 'wagon';

export interface BroadcastStingerEvent {
  id: string;
  type: 'FOUR' | 'SIX' | 'WICKET';
  title: string;
  subtitle: string;
  batterName?: string;
  bowlerName?: string;
  teamColor?: string;
  triggeredAt: string;
}

export interface BroadcastPayload {
  version: 1;
  channelId: string;
  sentAt: string;
  isDemo?: boolean;
  graphicMode: ObsGraphicMode;
  graphTab: ObsGraphTab;
  scorecardInnings: number;
  autoStingers: boolean;
  brandSettings: BrandSettings;
  config: MatchConfig;
  events: DeliveryEvent[];
  pendingStrikerId?: string | null;
  pendingNonStrikerId?: string | null;
  pendingBowlerId?: string | null;
  stinger?: BroadcastStingerEvent | null;
}

export type RelayConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export const BROADCAST_CHANNEL_NAME = 'sahir_obs_broadcast_v1';
export const BROADCAST_STORAGE_KEY = 'overlog_obs_broadcast_snapshot_v1';
export const BROADCAST_SETTINGS_KEY = 'overlog_obs_sync_settings_v1';

export interface BroadcastSyncConfig {
  wsUrl: string;
  room: string;
  wsEnabled: boolean;
  autoPush: boolean;
  autoStingers: boolean;
  graphicMode: ObsGraphicMode;
  graphTab: ObsGraphTab;
  scorecardInnings: number;
}

export function buildDefaultRelayUrl(room = 'live'): string {
  if (typeof window === 'undefined') {
    return `ws://localhost:3000/ws/broadcast?room=${encodeURIComponent(room)}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const safeRoom = room.trim() || 'live';
  return `${proto}//${window.location.host}/ws/broadcast?room=${encodeURIComponent(safeRoom)}`;
}

export function loadBroadcastSyncConfig(defaultRoom = 'live'): BroadcastSyncConfig {
  const cleanDefaultRoom = defaultRoom.trim() || 'live';
  const defaultWs = buildDefaultRelayUrl(cleanDefaultRoom);
  try {
    const raw = window.localStorage.getItem(BROADCAST_SETTINGS_KEY);
    if (!raw) {
      return {
        wsUrl: defaultWs,
        room: cleanDefaultRoom,
        wsEnabled: false,
        autoPush: true,
        autoStingers: true,
        graphicMode: 'lower-third',
        graphTab: 'worm',
        scorecardInnings: 1,
      };
    }
    const parsed = JSON.parse(raw) as Partial<BroadcastSyncConfig>;
    return {
      wsUrl: typeof parsed.wsUrl === 'string' && parsed.wsUrl.trim() ? parsed.wsUrl.trim() : defaultWs,
      room: typeof parsed.room === 'string' && parsed.room.trim() ? parsed.room.trim() : cleanDefaultRoom,
      wsEnabled: Boolean(parsed.wsEnabled),
      autoPush: parsed.autoPush !== false,
      autoStingers: parsed.autoStingers !== false,
      graphicMode:
        parsed.graphicMode === 'scorecard' ||
        parsed.graphicMode === 'graphs' ||
        parsed.graphicMode === 'hidden'
          ? parsed.graphicMode
          : 'lower-third',
      graphTab:
        parsed.graphTab === 'manhattan' || parsed.graphTab === 'wagon'
          ? parsed.graphTab
          : 'worm',
      scorecardInnings:
        typeof parsed.scorecardInnings === 'number' && parsed.scorecardInnings >= 1
          ? parsed.scorecardInnings
          : 1,
    };
  } catch {
    return {
      wsUrl: defaultWs,
      room: cleanDefaultRoom,
      wsEnabled: false,
      autoPush: true,
      autoStingers: true,
      graphicMode: 'lower-third',
      graphTab: 'worm',
      scorecardInnings: 1,
    };
  }
}

export function saveBroadcastSyncConfig(cfg: BroadcastSyncConfig): void {
  try {
    window.localStorage.setItem(BROADCAST_SETTINGS_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildObsOverlayUrl(opts: {
  matchId?: string;
  room: string;
  mode: ObsGraphicMode;
  graphTab?: ObsGraphTab;
  innings?: number;
  wsUrl?: string;
  includeWs?: boolean;
  demo?: boolean;
}): string {
  const origin =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '/';
  const params = new URLSearchParams();
  params.set('view', 'obs-overlay');
  if (opts.room.trim()) params.set('room', opts.room.trim());
  if (opts.matchId) params.set('matchId', opts.matchId);
  params.set('mode', opts.mode);
  if (opts.graphTab && opts.graphTab !== 'worm') {
    params.set('graph', opts.graphTab);
  }
  if (opts.innings && opts.innings > 1) {
    params.set('innings', String(opts.innings));
  }
  if (opts.includeWs && opts.wsUrl?.trim()) {
    params.set('ws', opts.wsUrl.trim());
  }
  if (opts.demo) {
    params.set('demo', '1');
  }
  return `${origin}?${params.toString()}`;
}

export function saveBroadcastSnapshotLocal(payload: BroadcastPayload): void {
  try {
    window.localStorage.setItem(BROADCAST_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function loadBroadcastSnapshotLocal(): BroadcastPayload | null {
  try {
    const raw = window.localStorage.getItem(BROADCAST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BroadcastPayload;
    if (parsed && parsed.config && Array.isArray(parsed.events)) {
      return parsed;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

export function postToBroadcastChannel(payload: BroadcastPayload, room?: string): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    ch.postMessage({
      type: 'state',
      room: (room || payload.channelId || 'live').trim(),
      payload,
    });
    ch.close();
  } catch {
    // Ignore channel errors
  }
}

export function parseBroadcastJsonInput(raw: string): BroadcastPayload | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    // Direct BroadcastPayload
    if (parsed.config && Array.isArray(parsed.events)) {
      const p = parsed as unknown as BroadcastPayload;
      return {
        version: 1,
        channelId: p.channelId || p.config.matchId,
        sentAt: p.sentAt || new Date().toISOString(),
        isDemo: Boolean(p.isDemo),
        graphicMode: p.graphicMode || 'lower-third',
        graphTab: p.graphTab || 'worm',
        scorecardInnings: p.scorecardInnings || 1,
        autoStingers: p.autoStingers !== false,
        brandSettings: p.brandSettings || DEFAULT_BRAND_SETTINGS,
        config: p.config,
        events: p.events,
        pendingStrikerId: p.pendingStrikerId ?? null,
        pendingNonStrikerId: p.pendingNonStrikerId ?? null,
        pendingBowlerId: p.pendingBowlerId ?? null,
        stinger: p.stinger ?? null,
      };
    }

    // Exported Scorecard JSON (from exportMatchScorecardJson)
    if (
      parsed.match &&
      typeof parsed.match === 'object' &&
      Array.isArray(parsed.events)
    ) {
      const cfg = parsed.match as MatchConfig;
      return {
        version: 1,
        channelId: cfg.matchId,
        sentAt: new Date().toISOString(),
        graphicMode: 'lower-third',
        graphTab: 'worm',
        scorecardInnings: 1,
        autoStingers: true,
        brandSettings:
          (parsed.brand as BrandSettings | undefined) || DEFAULT_BRAND_SETTINGS,
        config: cfg,
        events: parsed.events as DeliveryEvent[],
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function exportBroadcastPayloadJson(payload: BroadcastPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeTitle = payload.config.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  a.href = url;
  a.download = `${safeTitle || 'sahir_broadcast'}_obs_state.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function detectStingerFromNewEvent(
  event: DeliveryEvent,
  match: ComputedMatchState
): BroadcastStingerEvent | null {
  const inn =
    match.inningsMap[event.innings] ?? match.activeInnings;
  const batter =
    inn.battingTeam.players.find((p) => p.id === event.strikerId) ??
    inn.battingTeam.substitutes?.find((p) => p.id === event.strikerId);
  const dismissed =
    event.dismissedPlayerId
      ? inn.battingTeam.players.find((p) => p.id === event.dismissedPlayerId) ??
        inn.battingTeam.substitutes?.find((p) => p.id === event.dismissedPlayerId)
      : batter;
  const bowler =
    inn.bowlingTeam.players.find((p) => p.id === event.bowlerId) ??
    inn.bowlingTeam.substitutes?.find((p) => p.id === event.bowlerId);

  if (
    event.wicketType !== 'none' &&
    DISMISSAL_META[event.wicketType]?.countsAsTeamWicket
  ) {
    const disLabel = DISMISSAL_META[event.wicketType].label;
    return {
      id: `stg_${event.eventId}`,
      type: 'WICKET',
      title: 'WICKET!',
      subtitle: `${dismissed?.name ?? 'Batter'} · ${disLabel}${
        bowler ? ` · b ${bowler.shortName}` : ''
      }`,
      batterName: dismissed?.shortName ?? dismissed?.name,
      bowlerName: bowler?.shortName ?? bowler?.name,
      teamColor: inn.bowlingTeam.color,
      triggeredAt: new Date().toISOString(),
    };
  }

  if (event.runsOffBat === 6 && !event.isAllRun) {
    return {
      id: `stg_${event.eventId}`,
      type: 'SIX',
      title: 'MAXIMUM! 6',
      subtitle: `${batter?.name ?? 'Batter'} launches it over the rope!`,
      batterName: batter?.shortName ?? batter?.name,
      bowlerName: bowler?.shortName ?? bowler?.name,
      teamColor: inn.battingTeam.color,
      triggeredAt: new Date().toISOString(),
    };
  }

  if (event.runsOffBat === 4 && !event.isAllRun) {
    return {
      id: `stg_${event.eventId}`,
      type: 'FOUR',
      title: 'FOUR!',
      subtitle: `${batter?.name ?? 'Batter'} finds the boundary!`,
      batterName: batter?.shortName ?? batter?.name,
      bowlerName: bowler?.shortName ?? bowler?.name,
      teamColor: inn.battingTeam.color,
      triggeredAt: new Date().toISOString(),
    };
  }

  return null;
}

export function buildDemoBroadcastPayload(
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS,
  graphicMode: ObsGraphicMode = 'lower-third',
  graphTab: ObsGraphTab = 'worm',
  stinger: BroadcastStingerEvent | null = null
): BroadcastPayload {
  const baseCfg = createDefaultConfig({
    matchId: 'obs_demo_match',
    title: 'Sahir Falcons vs Metro Royals',
    venue: 'National Cricket Stadium',
    format: 'T20',
    totalOvers: 20,
    maxOversPerBowler: 4,
  });

  const falconsNames = [
    ['A. Khan', 'Aarav Khan'],
    ['Z. Malik', 'Zain Malik'],
    ['R. Sharma', 'Rohan Sharma'],
    ['F. Qureshi', 'Farhan Qureshi'],
    ['H. Patel', 'Harsh Patel'],
    ['S. Ali', 'Saad Ali'],
    ['U. Tariq', 'Usman Tariq'],
    ['B. Gill', 'Bilal Gill'],
    ['N. Verma', 'Nikhil Verma'],
    ['K. Hasan', 'Kamran Hasan'],
    ['D. Silva', 'Dilshan Silva'],
  ];

  const royalsNames = [
    ['M. Rizwan', 'M. Rizwan'],
    ['T. Iqbal', 'Tariq Iqbal'],
    ['V. Nair', 'Vikram Nair'],
    ['J. Butt', 'Junaid Butt'],
    ['S. Raza', 'Salman Raza'],
    ['O. Shah', 'Omar Shah'],
    ['A. Rashid', 'Adil Rashid'],
    ['L. Fernando', 'Lasith Fernando'],
    ['H. Rauf', 'Hamza Rauf'],
    ['M. Amir', 'M. Amir'],
    ['S. Afridi', 'Shaheen Afridi'],
  ];

  const config: MatchConfig = {
    ...baseCfg,
    teamA: {
      ...baseCfg.teamA,
      id: 'team_falcons',
      name: 'Sahir Falcons',
      shortCode: 'SFL',
      color: '#184285',
      players: baseCfg.teamA.players.map((p, idx) => ({
        ...p,
        shortName: falconsNames[idx]?.[0] ?? p.shortName,
        name: falconsNames[idx]?.[1] ?? p.name,
        battingStyle: idx === 1 || idx === 3 ? 'LHB' : 'RHB',
      })),
    },
    teamB: {
      ...baseCfg.teamB,
      id: 'team_royals',
      name: 'Metro Royals',
      shortCode: 'MTR',
      color: '#0095D9',
      players: baseCfg.teamB.players.map((p, idx) => ({
        ...p,
        shortName: royalsNames[idx]?.[0] ?? p.shortName,
        name: royalsNames[idx]?.[1] ?? p.name,
        battingStyle: idx === 0 || idx === 2 ? 'LHB' : 'RHB',
      })),
    },
    battingFirstTeamId: 'team_falcons',
    tossWinnerTeamId: 'team_falcons',
    tossDecision: 'bat',
  };

  const bBowl = config.teamB.players;
  const aBowl = config.teamA.players;

  const events = buildEventsFromScript(config, [
    // Innings 1 (6 overs powerplay sample)
    { innings: 1, bowlerId: bBowl[10].id, runsOffBat: 4, shotZone: 'cover' },
    { innings: 1, bowlerId: bBowl[10].id, runsOffBat: 1, shotZone: 'mid_wicket' },
    { innings: 1, bowlerId: bBowl[10].id, runsOffBat: 0 },
    { innings: 1, bowlerId: bBowl[10].id, runsOffBat: 6, shotZone: 'long_on' },
    { innings: 1, bowlerId: bBowl[10].id, runsOffBat: 2, shotZone: 'square_leg' },
    { innings: 1, bowlerId: bBowl[10].id, runsOffBat: 1, shotZone: 'straight' },

    { innings: 1, bowlerId: bBowl[9].id, runsOffBat: 0 },
    { innings: 1, bowlerId: bBowl[9].id, runsOffBat: 4, shotZone: 'fine_leg' },
    { innings: 1, bowlerId: bBowl[9].id, runsOffBat: 0, wicketType: 'caught', fielderId: bBowl[2].id },
    { innings: 1, bowlerId: bBowl[9].id, runsOffBat: 1, shotZone: 'third_man' },
    { innings: 1, bowlerId: bBowl[9].id, runsOffBat: 4, shotZone: 'extra_cover' },
    { innings: 1, bowlerId: bBowl[9].id, runsOffBat: 2, shotZone: 'mid_on' },

    { innings: 1, bowlerId: bBowl[8].id, runsOffBat: 6, shotZone: 'mid_wicket' },
    { innings: 1, bowlerId: bBowl[8].id, runsOffBat: 1, shotZone: 'cover' },
    { innings: 1, bowlerId: bBowl[8].id, extraType: 'wide', extraRuns: 1 },
    { innings: 1, bowlerId: bBowl[8].id, runsOffBat: 4, shotZone: 'point' },
    { innings: 1, bowlerId: bBowl[8].id, runsOffBat: 0 },
    { innings: 1, bowlerId: bBowl[8].id, runsOffBat: 2, shotZone: 'long_off' },
    { innings: 1, bowlerId: bBowl[8].id, runsOffBat: 1, shotZone: 'fine_leg' },

    { innings: 1, bowlerId: bBowl[7].id, runsOffBat: 1, shotZone: 'mid_off' },
    { innings: 1, bowlerId: bBowl[7].id, runsOffBat: 6, shotZone: 'straight' },
    { innings: 1, bowlerId: bBowl[7].id, runsOffBat: 4, shotZone: 'square_leg' },
    { innings: 1, bowlerId: bBowl[7].id, runsOffBat: 0, wicketType: 'bowled' },
    { innings: 1, bowlerId: bBowl[7].id, runsOffBat: 0 },
    { innings: 1, bowlerId: bBowl[7].id, runsOffBat: 2, shotZone: 'cover' },

    // Innings 2 chase in progress (3.4 overs)
    { innings: 2, bowlerId: aBowl[10].id, runsOffBat: 4, shotZone: 'cover' },
    { innings: 2, bowlerId: aBowl[10].id, runsOffBat: 1, shotZone: 'third_man' },
    { innings: 2, bowlerId: aBowl[10].id, runsOffBat: 2, shotZone: 'mid_wicket' },
    { innings: 2, bowlerId: aBowl[10].id, runsOffBat: 0 },
    { innings: 2, bowlerId: aBowl[10].id, runsOffBat: 6, shotZone: 'long_on' },
    { innings: 2, bowlerId: aBowl[10].id, runsOffBat: 1, shotZone: 'square_leg' },

    { innings: 2, bowlerId: aBowl[9].id, runsOffBat: 4, shotZone: 'extra_cover' },
    { innings: 2, bowlerId: aBowl[9].id, runsOffBat: 0 },
    { innings: 2, bowlerId: aBowl[9].id, runsOffBat: 0, wicketType: 'lbw' },
    { innings: 2, bowlerId: aBowl[9].id, runsOffBat: 1, shotZone: 'fine_leg' },
    { innings: 2, bowlerId: aBowl[9].id, runsOffBat: 2, shotZone: 'long_off' },
    { innings: 2, bowlerId: aBowl[9].id, runsOffBat: 4, shotZone: 'point' },

    { innings: 2, bowlerId: aBowl[8].id, runsOffBat: 1, shotZone: 'mid_on' },
    { innings: 2, bowlerId: aBowl[8].id, extraType: 'noball', extraRuns: 1, runsOffBat: 4, shotZone: 'square_leg' },
    { innings: 2, bowlerId: aBowl[8].id, runsOffBat: 6, shotZone: 'straight' },
    { innings: 2, bowlerId: aBowl[8].id, runsOffBat: 1, shotZone: 'cover' },
    { innings: 2, bowlerId: aBowl[8].id, runsOffBat: 0 },
    { innings: 2, bowlerId: aBowl[8].id, runsOffBat: 2, shotZone: 'mid_wicket' },
    { innings: 2, bowlerId: aBowl[8].id, runsOffBat: 1, shotZone: 'long_on' },

    { innings: 2, bowlerId: aBowl[7].id, runsOffBat: 4, shotZone: 'fine_leg' },
    { innings: 2, bowlerId: aBowl[7].id, runsOffBat: 0 },
    { innings: 2, bowlerId: aBowl[7].id, runsOffBat: 2, shotZone: 'cover' },
    { innings: 2, bowlerId: aBowl[7].id, runsOffBat: 6, shotZone: 'long_off' },
  ]);

  // Mark Innings 1 declared/complete at 4 overs so Innings 2 has a live chase target
  const demoConfig: MatchConfig = {
    ...config,
    endedInnings: {
      1: { reason: 'declared', note: 'Demo Broadcast Innings' },
    },
  };

  return {
    version: 1,
    channelId: demoConfig.matchId,
    sentAt: new Date().toISOString(),
    isDemo: true,
    graphicMode,
    graphTab,
    scorecardInnings: 2,
    autoStingers: true,
    brandSettings,
    config: demoConfig,
    events,
    stinger,
  };
}

export function computeBroadcastMatchState(payload: BroadcastPayload): ComputedMatchState {
  const hasInn2 = payload.events.some((e) => e.innings === 2);
  const preferredInnings = hasInn2 ? 2 : 1;
  return computeMatchState(payload.config, payload.events, preferredInnings);
}
