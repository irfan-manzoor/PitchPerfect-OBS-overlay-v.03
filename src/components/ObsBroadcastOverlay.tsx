import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getShotZoneLabel,
  getWagonWheelZoneForShotZone,
  SHOT_ZONES,
  WAGON_WHEEL_ZONES,
  WagonWheelZoneId,
} from '../engine/formats';
import { createDefaultConfig, getPlayerRoleTags } from '../engine/seed';
import {
  ComputedMatchState,
  DeliveryEvent,
  InningsState,
  Player,
} from '../engine/types';
import {
  BROADCAST_CHANNEL_NAME,
  BROADCAST_STORAGE_KEY,
  BroadcastPayload,
  BroadcastStingerEvent,
  buildDefaultRelayUrl,
  buildDemoBroadcastPayload,
  computeBroadcastMatchState,
  detectStingerFromNewEvent,
  loadBroadcastSnapshotLocal,
  loadBroadcastSyncConfig,
  ObsGraphicMode,
  ObsGraphTab,
  parseBroadcastJsonInput,
  RelayConnectionStatus,
} from '../services/broadcastSync';
import { DEFAULT_BRAND_SETTINGS } from '../services/brandSettings';
import { SahirEmblem } from './SahirBrand';

interface ObsOverlayQueryParams {
  room: string | null;
  matchId: string | null;
  mode: ObsGraphicMode | null;
  graph: ObsGraphTab | null;
  innings: number | null;
  ws: string | null;
  demo: boolean;
}

function readObsQueryParams(): ObsOverlayQueryParams {
  if (typeof window === 'undefined') {
    return { room: null, matchId: null, mode: null, graph: null, innings: null, ws: null, demo: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawMode = params.get('mode');
  const mode: ObsGraphicMode | null =
    rawMode === 'lower-third' ||
    rawMode === 'scorecard' ||
    rawMode === 'graphs' ||
    rawMode === 'hidden'
      ? rawMode
      : null;

  const rawGraph = params.get('graph');
  const graph: ObsGraphTab | null =
    rawGraph === 'worm' || rawGraph === 'manhattan' || rawGraph === 'wagon'
      ? rawGraph
      : null;

  const rawInn = Number(params.get('innings'));
  const innings = Number.isFinite(rawInn) && rawInn >= 1 ? rawInn : null;

  return {
    room: params.get('room'),
    matchId: params.get('matchId'),
    mode,
    graph,
    innings,
    ws: params.get('ws'),
    demo: params.get('demo') === '1' || params.get('demo') === 'true',
  };
}

function polarPoint(cx: number, cy: number, r: number, compassDeg: number) {
  const rad = ((compassDeg - 90) * Math.PI) / 180;
  return {
    x: cx + Math.cos(rad) * r,
    y: cy + Math.sin(rad) * r,
  };
}

function deliveryPillStyle(
  code: string,
  isWicket: boolean,
  isBoundary: boolean,
  isExtra: boolean
): string {
  if (isWicket || code === 'RO' || code === 'TO') {
    return 'bg-[#E14B5A] text-white border-[#F43F5E]';
  }
  if (isBoundary) {
    return 'bg-[#10B981] text-white border-[#34D399]';
  }
  if (isExtra) {
    return 'bg-[#475569] text-white border-[#64748B]';
  }
  if (code === '0') {
    return 'bg-white/10 text-slate-300 border-white/15';
  }
  return 'bg-[#0095D9]/25 text-white border-[#0095D9]/60';
}

interface ObsBroadcastOverlayProps {
  fallbackPayload?: BroadcastPayload | null;
}

export const ObsBroadcastOverlay: React.FC<ObsBroadcastOverlayProps> = ({
  fallbackPayload = null,
}) => {
  const query = useMemo(() => readObsQueryParams(), []);
  const savedSyncSettings = useMemo(
    () => loadBroadcastSyncConfig(query.matchId || 'live'),
    [query.matchId]
  );
  const effectiveRoom =
    query.room?.trim() ||
    query.matchId?.trim() ||
    savedSyncSettings.room ||
    'live';
  const effectiveWsUrl =
    query.ws?.trim() ||
    savedSyncSettings.wsUrl?.trim() ||
    buildDefaultRelayUrl(effectiveRoom);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [payload, setPayload] = useState<BroadcastPayload | null>(() => {
    if (query.demo) {
      return buildDemoBroadcastPayload(
        DEFAULT_BRAND_SETTINGS,
        query.mode ?? 'lower-third',
        query.graph ?? 'worm'
      );
    }
    const local = loadBroadcastSnapshotLocal();
    if (
      local &&
      (!query.room || local.channelId === effectiveRoom || local.isDemo) &&
      (!query.matchId || query.room || local.config.matchId === query.matchId || local.channelId === query.matchId)
    ) {
      return local;
    }
    if (fallbackPayload) return fallbackPayload;
    return local;
  });

  const [localModeOverride, setLocalModeOverride] = useState<ObsGraphicMode | null>(null);
  const [localGraphOverride, setLocalGraphOverride] = useState<ObsGraphTab | null>(null);
  const [localInningsOverride, setLocalInningsOverride] = useState<number | null>(null);
  const [wsStatus, setWsStatus] = useState<RelayConnectionStatus>('disconnected');
  const [activeStinger, setActiveStinger] = useState<BroadcastStingerEvent | null>(null);

  const lastSeenEventCountRef = useRef<number>(payload?.events.length ?? 0);
  const lastSeenMatchIdRef = useRef<string>(payload?.config.matchId ?? '');
  const lastSeenStingerIdRef = useRef<string | null>(payload?.stinger?.id ?? null);
  const stingerTimerRef = useRef<number | null>(null);

  // Enforce true transparent canvas on document/body without scrollbars
  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyClass = document.body.className;

    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.backgroundColor = 'transparent';
    document.body.style.overflow = 'hidden';
    document.body.className = 'bg-transparent text-white antialiased select-none';

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      document.body.style.overflow = prevBodyOverflow;
      document.body.className = prevBodyClass;
    };
  }, []);

  const showStinger = (stinger: BroadcastStingerEvent) => {
    if (stingerTimerRef.current !== null) {
      window.clearTimeout(stingerTimerRef.current);
    }
    setActiveStinger(stinger);
    stingerTimerRef.current = window.setTimeout(() => {
      setActiveStinger(null);
      stingerTimerRef.current = null;
    }, 3800);
  };

  useEffect(() => {
    return () => {
      if (stingerTimerRef.current !== null) {
        window.clearTimeout(stingerTimerRef.current);
      }
    };
  }, []);

  const applyIncomingPayload = (incoming: BroadcastPayload, incomingRoom?: string) => {
    const resolvedRoom = incomingRoom?.trim() || incoming.channelId?.trim();
    if (query.room && resolvedRoom && resolvedRoom !== effectiveRoom && !incoming.isDemo) {
      return;
    }
    if (
      !query.room &&
      query.matchId &&
      !incoming.isDemo &&
      incoming.config.matchId !== query.matchId &&
      incoming.channelId !== query.matchId
    ) {
      return;
    }

    setPayload(incoming);

    // Trigger explicit stinger if new
    if (
      incoming.stinger &&
      incoming.stinger.id !== lastSeenStingerIdRef.current
    ) {
      lastSeenStingerIdRef.current = incoming.stinger.id;
      showStinger(incoming.stinger);
      lastSeenMatchIdRef.current = incoming.config.matchId;
      lastSeenEventCountRef.current = incoming.events.length;
      return;
    }

    // Or auto-detect stinger from newly appended event
    const sameMatch = lastSeenMatchIdRef.current === incoming.config.matchId;
    const prevCount = lastSeenEventCountRef.current;
    lastSeenMatchIdRef.current = incoming.config.matchId;
    lastSeenEventCountRef.current = incoming.events.length;

    if (
      sameMatch &&
      incoming.autoStingers !== false &&
      incoming.events.length === prevCount + 1
    ) {
      const latestEv = incoming.events[incoming.events.length - 1];
      const computed = computeBroadcastMatchState(incoming);
      const detected = detectStingerFromNewEvent(latestEv, computed);
      if (detected && detected.id !== lastSeenStingerIdRef.current) {
        lastSeenStingerIdRef.current = detected.id;
        showStinger(detected);
      }
    }
  };

  // Subscribe to BroadcastChannel + localStorage updates (secondary same-origin fallback)
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.onmessage = (ev) => {
        const data = ev.data as {
          type?: string;
          room?: string;
          payload?: BroadcastPayload;
        };
        if (
          (data?.type === 'state' || data?.type === 'broadcast:state') &&
          data.payload
        ) {
          applyIncomingPayload(data.payload, data.room);
        }
      };
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === BROADCAST_STORAGE_KEY && ev.newValue) {
        const parsed = parseBroadcastJsonInput(ev.newValue);
        if (parsed) applyIncomingPayload(parsed, parsed.channelId);
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRoom, query.matchId, query.room]);

  // Connect to WebSocket relay (using ?ws= and ?room= or saved Broadcast Sync settings) with automatic reconnect
  useEffect(() => {
    if (!effectiveWsUrl) return;

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let stopped = false;
    let retryMs = 1500;

    const connect = () => {
      if (stopped) return;
      try {
        setWsStatus('connecting');
        ws = new WebSocket(effectiveWsUrl);
      } catch {
        setWsStatus('error');
        reconnectTimer = window.setTimeout(() => {
          retryMs = Math.min(10000, Math.round(retryMs * 1.4));
          connect();
        }, retryMs);
        return;
      }

      ws.onopen = () => {
        if (stopped) return;
        retryMs = 1500;
        setWsStatus('connected');
        ws?.send(JSON.stringify({ type: 'hello', room: effectiveRoom }));
      };

      ws.onmessage = (ev) => {
        if (stopped || typeof ev.data !== 'string') return;
        try {
          const parsed = JSON.parse(ev.data) as {
            type?: string;
            room?: string;
            payload?: BroadcastPayload;
          };
          if (
            (parsed?.type === 'state' || parsed?.type === 'broadcast:state') &&
            parsed.payload
          ) {
            if (
              parsed.room &&
              parsed.room.trim() &&
              parsed.room.trim() !== effectiveRoom
            ) {
              return;
            }
            applyIncomingPayload(parsed.payload, parsed.room);
          } else {
            const direct = parseBroadcastJsonInput(ev.data);
            if (direct) applyIncomingPayload(direct, direct.channelId);
          }
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onerror = () => {
        if (!stopped) setWsStatus('error');
      };

      ws.onclose = () => {
        if (stopped) return;
        setWsStatus('disconnected');
        reconnectTimer = window.setTimeout(() => {
          retryMs = Math.min(10000, Math.round(retryMs * 1.4));
          connect();
        }, retryMs);
      };
    };

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      try {
        ws?.close();
      } catch {
        // Ignore close errors
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveWsUrl, effectiveRoom]);

  // Effective display payload (fallback to empty starter match if nothing pushed yet)
  const effectivePayload: BroadcastPayload = useMemo(() => {
    if (payload) return payload;
    const cfg = createDefaultConfig();
    return {
      version: 1,
      channelId: cfg.matchId,
      sentAt: new Date().toISOString(),
      graphicMode: query.mode ?? 'lower-third',
      graphTab: query.graph ?? 'worm',
      scorecardInnings: query.innings ?? 1,
      autoStingers: true,
      brandSettings: DEFAULT_BRAND_SETTINGS,
      config: cfg,
      events: [],
    };
  }, [payload, query.mode, query.graph, query.innings]);

  const match = useMemo(
    () => computeBroadcastMatchState(effectivePayload),
    [effectivePayload]
  );

  const graphicMode: ObsGraphicMode =
    localModeOverride ??
    (payload ? effectivePayload.graphicMode : query.mode ?? effectivePayload.graphicMode);

  const graphTab: ObsGraphTab =
    localGraphOverride ??
    (payload ? effectivePayload.graphTab : query.graph ?? effectivePayload.graphTab);

  const scorecardInningsNum: number =
    localInningsOverride ??
    (payload ? effectivePayload.scorecardInnings : query.innings ?? match.activeInningsNumber);

  const handleLoadJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBroadcastJsonInput(text);
      if (parsed) {
        applyIncomingPayload(parsed);
      }
    } catch {
      // Ignore malformed file
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-transparent text-white"
      style={{ backgroundColor: 'transparent' }}
    >
      {/* Hidden-until-hovered producer helper bar (invisible in OBS Browser Source) */}
      <div className="fixed top-3 right-3 z-50 opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0F172A]/90 border border-white/15 shadow-xl text-[11px]">
        <span className="font-mono text-[#9BD2E9] pr-1.5 border-r border-white/15">
          OBS {wsStatus === 'connected' ? 'WS' : 'Local'}
        </span>
        {(
          [
            { id: 'lower-third', label: 'Lower-3rd' },
            { id: 'scorecard', label: 'Scorecard' },
            { id: 'graphs', label: 'Graphs' },
            { id: 'hidden', label: 'Hide' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setLocalModeOverride(m.id)}
            className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
              graphicMode === m.id
                ? 'bg-[#0095D9] text-white'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            {m.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() =>
            applyIncomingPayload(
              buildDemoBroadcastPayload(
                effectivePayload.brandSettings,
                graphicMode === 'hidden' ? 'lower-third' : graphicMode,
                graphTab
              )
            )
          }
          className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
        >
          Demo
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
        >
          Load JSON
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleLoadJsonFile}
          className="hidden"
        />
      </div>

      {/* Animated Event Stinger Banner (FOUR! / SIX! / WICKET!) */}
      <AnimatePresence>
        {activeStinger && graphicMode !== 'hidden' && (
          <motion.div
            key={activeStinger.id}
            initial={{ opacity: 0, y: 28, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-0 bottom-28 md:bottom-32 z-40 flex justify-center px-6 pointer-events-none"
          >
            <div
              className={`relative overflow-hidden rounded-2xl border shadow-2xl px-8 py-4 min-w-[420px] max-w-[780px] flex items-center justify-between gap-6 ${
                activeStinger.type === 'WICKET'
                  ? 'bg-gradient-to-r from-[#881337] via-[#BE123C] to-[#E14B5A] border-[#FDA4AF]/50'
                  : activeStinger.type === 'SIX'
                    ? 'bg-gradient-to-r from-[#0F2A56] via-[#184285] to-[#0095D9] border-[#9BD2E9]/60'
                    : 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#10B981] border-[#6EE7B7]/50'
              }`}
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-white/95 flex items-center justify-center shrink-0 shadow-md">
                  <SahirEmblem className="w-8 h-8" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-3xl md:text-4xl font-extrabold tracking-tight text-white leading-none">
                    {activeStinger.title}
                  </div>
                  <div className="text-sm md:text-base font-semibold text-white/90 mt-1 truncate">
                    {activeStinger.subtitle}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 pl-4 border-l border-white/25">
                <div className="text-[11px] font-bold uppercase tracking-widest text-white/80">
                  {match.activeInnings.battingTeam.shortCode}
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-white">
                  {match.activeInnings.runs}/{match.activeInnings.wickets}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Broadcast Graphic State Switcher */}
      <AnimatePresence mode="wait">
        {graphicMode === 'lower-third' && (
          <motion.div
            key="lower-third"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-0 bottom-0 z-30 px-4 sm:px-8 pb-5 sm:pb-7 flex justify-center pointer-events-none"
          >
            <BroadcastLowerThird
              match={match}
              payload={effectivePayload}
            />
          </motion.div>
        )}

        {graphicMode === 'scorecard' && (
          <motion.div
            key="scorecard"
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-8 pointer-events-none"
          >
            <div className="w-full max-w-[1460px] pointer-events-auto">
              <BroadcastScorecardCard
                match={match}
                payload={effectivePayload}
                inningsNumber={scorecardInningsNum}
                onSelectInnings={setLocalInningsOverride}
              />
            </div>
          </motion.div>
        )}

        {graphicMode === 'graphs' && (
          <motion.div
            key="graphs"
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-8 pointer-events-none"
          >
            <div className="w-full max-w-[1320px] pointer-events-auto">
              <BroadcastGraphsCard
                match={match}
                events={effectivePayload.events}
                brandOrg={effectivePayload.brandSettings.organizationName}
                graphTab={graphTab}
                onSelectGraphTab={setLocalGraphOverride}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
 * 1. BOTTOM BROADCAST LOWER-THIRD BAR
 * ========================================================================== */
const BroadcastLowerThird: React.FC<{
  match: ComputedMatchState;
  payload: BroadcastPayload;
}> = ({ match, payload }) => {
  const inn = match.activeInnings;
  const inn1 = match.inningsMap[1];
  const isChasing = inn.inningsNumber === 2 && inn.target !== null;

  const strikerId = payload.pendingStrikerId ?? inn.strikerId ?? inn.battingTeam.players[0]?.id;
  const nonStrikerId =
    payload.pendingNonStrikerId ?? inn.nonStrikerId ?? inn.battingTeam.players[1]?.id;
  const bowlerId =
    payload.pendingBowlerId ??
    (inn.requiresBowlerChange
      ? inn.eligibleBowlers[0]?.playerId ?? inn.currentBowlerId
      : inn.currentBowlerId);

  const striker = inn.batters.find((b) => b.playerId === strikerId) ?? inn.batters.find((b) => b.isAtCrease && b.isOnStrike);
  const nonStriker = inn.batters.find((b) => b.playerId === nonStrikerId) ?? inn.batters.find((b) => b.isAtCrease && !b.isOnStrike);
  const bowler = inn.bowlers.find((bw) => bw.playerId === bowlerId) ?? inn.bowlers.find((bw) => bw.isCurrentBowler);

  const currentOver = inn.overs[inn.overs.length - 1];
  const recentBalls =
    currentOver && currentOver.balls.length > 0
      ? currentOver.balls
      : inn.ballSummaries.slice(-6);

  const bowlerMaidens = bowler?.maidens ?? 0;

  return (
    <div className="w-full max-w-[1740px] rounded-2xl overflow-hidden shadow-[0_18px_45px_rgba(15,23,42,0.55)] border border-[#334155]/80 bg-[#0F172A]/95 text-white">
      {/* Top thin Sahir Associates broadcast accent strip */}
      <div className="h-1 w-full bg-gradient-to-r from-[#184285] via-[#0095D9] to-[#9BD2E9]" />

      <div className="grid grid-cols-12 items-stretch divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        {/* Zone 1: Teams & Primary Score (4 cols) */}
        <div className="col-span-12 lg:col-span-4 px-4 sm:px-5 py-3 bg-gradient-to-r from-[#184285] to-[#1E3A8A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-xl border border-white/25 flex items-center justify-center font-mono text-sm font-extrabold text-white shrink-0 shadow-sm"
              style={{ backgroundColor: inn.battingTeam.color || '#0095D9' }}
            >
              {inn.battingTeam.shortCode.slice(0, 3)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#9BD2E9] font-semibold">
                <span className="truncate">{inn.battingTeam.shortCode} vs {inn.bowlingTeam.shortCode}</span>
                {inn.activePowerplay && (
                  <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-mono font-bold text-white">
                    {inn.activePowerplay.label}
                  </span>
                )}
                {inn.isFreeHit && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#0F172A] text-[10px] font-mono font-extrabold">
                    FREE HIT
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2.5 mt-0.5">
                <span className="font-mono tabular-nums text-3xl sm:text-[34px] font-extrabold tracking-tight leading-none text-white">
                  {inn.runs}/{inn.wickets}
                </span>
                <span className="font-mono tabular-nums text-sm font-bold text-[#9BD2E9]">
                  {inn.oversDisplay}
                  <span className="text-white/60 font-medium">/{inn.totalOversAllowed}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="text-right shrink-0 font-mono tabular-nums">
            <div className="text-[11px] font-semibold text-[#9BD2E9]">
              CRR <span className="text-white font-bold">{inn.currentRunRate.toFixed(2)}</span>
            </div>
            {isChasing ? (
              <>
                <div className="text-[11px] font-semibold text-[#9BD2E9] mt-0.5">
                  RRR{' '}
                  <span className="text-white font-bold">
                    {inn.requiredRunRate !== null ? inn.requiredRunRate.toFixed(2) : '—'}
                  </span>
                </div>
                <div className="text-[11px] font-bold text-white bg-[#0095D9]/35 border border-[#0095D9]/60 rounded px-1.5 py-0.5 mt-1">
                  {inn.runsNeeded !== null && inn.runsNeeded <= 0
                    ? `Target ${inn.target} reached`
                    : `Need ${inn.runsNeeded} off ${inn.remainingBalls}b`}
                </div>
              </>
            ) : inn1 && inn.inningsNumber === 2 ? (
              <div className="text-[11px] text-white/80 mt-0.5">
                {inn1.battingTeam.shortCode} {inn1.runs}/{inn1.wickets}
              </div>
            ) : (
              <div className="text-[11px] text-white/75 mt-0.5">
                1st Inn · {match.config.format}
              </div>
            )}
          </div>
        </div>

        {/* Zone 2: Batters at Crease (3 cols) */}
        <div className="col-span-12 sm:col-span-6 lg:col-span-3 px-4 py-2.5 flex flex-col justify-center gap-1.5 bg-[#0F172A]">
          {[
            { stats: striker, onStrike: true },
            { stats: nonStriker, onStrike: false },
          ].map(({ stats, onStrike }, idx) => (
            <div
              key={stats?.playerId ?? idx}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    onStrike ? 'bg-[#0095D9]' : 'bg-white/20'
                  }`}
                />
                <span
                  className={`truncate ${
                    onStrike ? 'font-bold text-white' : 'font-medium text-slate-300'
                  }`}
                >
                  {stats ? stats.player.shortName : '—'}
                  {onStrike && stats ? '*' : ''}
                </span>
              </div>
              <div className="font-mono tabular-nums shrink-0 flex items-baseline gap-1">
                <span className={onStrike ? 'font-bold text-white text-base' : 'font-semibold text-slate-200 text-sm'}>
                  {stats ? stats.runs : 0}
                </span>
                <span className="text-xs text-slate-400">
                  ({stats ? stats.balls : 0})
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Zone 3: Bowler & Current Over Balls (4 cols) */}
        <div className="col-span-12 sm:col-span-6 lg:col-span-4 px-4 py-2.5 flex flex-col justify-center gap-2 bg-[#131D31]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9BD2E9] shrink-0">
                Bowler
              </span>
              <span className="text-sm font-bold text-white truncate">
                {bowler ? bowler.player.shortName : 'Select Bowler'}
              </span>
            </div>
            <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#9BD2E9] shrink-0">
              {bowler
                ? `${bowler.oversDisplay}-${bowlerMaidens}-${bowler.runsConceded}-${bowler.wickets}`
                : '0.0-0-0-0'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 shrink-0 mr-1">
              {currentOver ? `Ov ${currentOver.displayOver}` : 'Balls'}
            </span>
            {recentBalls.length === 0 ? (
              <span className="text-xs text-slate-400">Ready for first delivery</span>
            ) : (
              recentBalls.map((b) => (
                <span
                  key={b.event.eventId}
                  className={`min-w-[28px] h-7 px-1.5 rounded-md border font-mono tabular-nums text-xs font-extrabold inline-flex items-center justify-center shrink-0 ${deliveryPillStyle(
                    b.code,
                    b.isWicket,
                    b.isBoundary,
                    b.isExtra
                  )}`}
                >
                  {b.code}
                </span>
              ))
            )}
          </div>
        </div>

        {/* Zone 4: Sahir Associates Brand Crest (1 col) */}
        <div className="hidden lg:flex col-span-1 bg-white text-[#1E293B] px-2.5 py-2 flex-col items-center justify-center text-center">
          <SahirEmblem className="w-7 h-7" />
          <span className="font-display text-[9px] font-extrabold tracking-[0.14em] text-[#3B5563] mt-1 leading-tight truncate max-w-full">
            {payload.brandSettings.organizationName.split(/\s+/)[0]?.toUpperCase() || 'SAHIR'}
          </span>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. BROADCAST SCORECARD CARD
 * ========================================================================== */
const BroadcastScorecardCard: React.FC<{
  match: ComputedMatchState;
  payload: BroadcastPayload;
  inningsNumber: number;
  onSelectInnings: (inn: number) => void;
}> = ({ match, payload, inningsNumber, onSelectInnings }) => {
  const inn: InningsState =
    match.inningsMap[inningsNumber] ?? match.activeInnings;
  const batted = inn.batters.filter((b) => b.didBat);
  const didNotBat = inn.batters.filter((b) => !b.didBat);
  const bowled = inn.bowlers.filter(
    (bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0
  );

  return (
    <div className="rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(15,23,42,0.55)] border border-[#CBD5E1] bg-white text-[#1E293B]">
      {/* Royal Blue Header */}
      <div className="bg-gradient-to-r from-[#184285] via-[#1E4E9C] to-[#0095D9] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
            <SahirEmblem className="w-8 h-8" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#9BD2E9] truncate">
              {payload.brandSettings.organizationName} · {match.config.venue}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight truncate">
              {match.config.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {match.inningsOrder.length > 1 && (
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/15 border border-white/20">
              {match.inningsOrder.map((n) => {
                const innItem = match.inningsMap[n];
                if (!innItem) return null;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onSelectInnings(n)}
                    className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                      inn.inningsNumber === n
                        ? 'bg-white text-[#184285]'
                        : 'text-white/85 hover:text-white'
                    }`}
                  >
                    {innItem.battingTeam.shortCode} {innItem.runs}/{innItem.wickets}
                  </button>
                );
              })}
            </div>
          )}

          <div className="text-right">
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold leading-none">
              {inn.battingTeam.shortCode} {inn.runs}/{inn.wickets}
            </div>
            <div className="font-mono tabular-nums text-xs text-[#9BD2E9] mt-1">
              {inn.oversDisplay} / {inn.totalOversAllowed} ov · CRR {inn.currentRunRate.toFixed(2)}
              {inn.target !== null ? ` · Target ${inn.target}` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Match Result / Situation Strip */}
      <div className="px-6 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#184285]">
        <span>{match.resultText}</span>
        <span className="font-mono tabular-nums text-[#475569]">
          Extras: {inn.extras.total} (wd {inn.extras.wides}, nb {inn.extras.noballs}, b {inn.extras.byes}, lb {inn.extras.legbyes}
          {inn.extras.penalty > 0 ? `, pen ${inn.extras.penalty}` : ''})
        </span>
      </div>

      {/* 2-Column Batting & Bowling Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
        {/* Batting Card (7 cols) */}
        <div className="lg:col-span-7 overflow-hidden">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                <th className="py-2.5 pl-5 text-left">Batter</th>
                <th className="py-2.5 px-2 text-left">Status</th>
                <th className="py-2.5 px-2 text-right">R</th>
                <th className="py-2.5 px-2 text-right">B</th>
                <th className="py-2.5 px-2 text-right">4s</th>
                <th className="py-2.5 px-2 text-right">6s</th>
                <th className="py-2.5 pr-5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {batted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-[#64748B]">
                    Innings has not started yet.
                  </td>
                </tr>
              ) : (
                batted.slice(0, 11).map((b) => (
                  <tr
                    key={b.playerId}
                    className={b.isAtCrease ? 'bg-[#EFF6FF]/70' : 'bg-white'}
                  >
                    <td className="py-2 pl-5 font-bold text-[#1E293B]">
                      {b.player.name}
                      <span className="text-[11px] font-semibold text-[#64748B]">
                        {getPlayerRoleTags(inn.battingTeam, b.playerId)}
                      </span>
                      {b.isAtCrease && (
                        <span className="ml-1 text-[#0095D9] font-extrabold">*</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-xs text-[#475569] truncate max-w-[180px]">
                      {b.dismissalText}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-extrabold text-[#184285]">
                      {b.runs}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                      {b.balls}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                      {b.fours}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                      {b.sixes}
                    </td>
                    <td className="py-2 pr-5 text-right font-mono tabular-nums text-[#475569]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {didNotBat.length > 0 && (
            <div className="px-5 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[11px] text-[#475569]">
              <strong className="text-[#1E293B]">Yet to Bat:</strong>{' '}
              {didNotBat.map((p) => p.player.shortName).join(', ')}
            </div>
          )}
        </div>

        {/* Bowling + Fall of Wickets (5 cols) */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                <th className="py-2.5 pl-4 text-left">Bowler</th>
                <th className="py-2.5 px-2 text-right">O</th>
                <th className="py-2.5 px-2 text-right">M</th>
                <th className="py-2.5 px-2 text-right">R</th>
                <th className="py-2.5 px-2 text-right">W</th>
                <th className="py-2.5 pr-5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {bowled.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-[#64748B]">
                    No deliveries bowled yet.
                  </td>
                </tr>
              ) : (
                bowled.slice(0, 8).map((bw) => (
                  <tr
                    key={bw.playerId}
                    className={bw.isCurrentBowler ? 'bg-[#EFF6FF]/60' : ''}
                  >
                    <td className="py-2 pl-4 font-bold text-[#1E293B]">
                      {bw.player.name}
                      {bw.isCurrentBowler ? ' •' : ''}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                      {bw.oversDisplay}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                      {bw.maidens}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-[#475569]">
                      {bw.runsConceded}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-extrabold text-[#184285]">
                      {bw.wickets}
                    </td>
                    <td className="py-2 pr-5 text-right font-mono tabular-nums text-[#475569]">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {inn.fallOfWickets.length > 0 && (
            <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[11px] text-[#475569]">
              <div className="font-bold uppercase tracking-wider text-[10px] text-[#184285] mb-1">
                Fall of Wickets
              </div>
              <div className="font-mono tabular-nums leading-relaxed">
                {inn.fallOfWickets
                  .map(
                    (fow) =>
                      `${fow.wicketNumber}-${fow.score} (${fow.dismissedPlayerName}, ${fow.oversDisplay})`
                  )
                  .join(' · ')}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. BROADCAST GRAPHS CARD (WORM / MANHATTAN / WAGON WHEEL)
 * ========================================================================== */
const BroadcastGraphsCard: React.FC<{
  match: ComputedMatchState;
  events: readonly DeliveryEvent[];
  brandOrg: string;
  graphTab: ObsGraphTab;
  onSelectGraphTab: (tab: ObsGraphTab) => void;
}> = ({ match, events, brandOrg, graphTab, onSelectGraphTab }) => {
  const inn1 = match.inningsMap[1];
  const inn2 = match.inningsMap[2];

  const maxOvers = Math.max(inn1?.overs.length ?? 0, inn2?.overs.length ?? 0);
  const series = useMemo(() => {
    const pts: Array<{
      over: number;
      inn1Runs: number | null;
      inn1Cum: number | null;
      inn1Wkts: number;
      inn2Runs: number | null;
      inn2Cum: number | null;
      inn2Wkts: number;
    }> = [];
    for (let i = 0; i < maxOvers; i++) {
      const o1 = inn1?.overs[i];
      const o2 = inn2?.overs[i];
      pts.push({
        over: i + 1,
        inn1Runs: o1 ? o1.runsInOver : null,
        inn1Cum: o1 ? o1.teamScoreAtEnd : null,
        inn1Wkts: o1 ? o1.wicketsInOver : 0,
        inn2Runs: o2 ? o2.runsInOver : null,
        inn2Cum: o2 ? o2.teamScoreAtEnd : null,
        inn2Wkts: o2 ? o2.wicketsInOver : 0,
      });
    }
    return pts;
  }, [inn1, inn2, maxOvers]);

  const W = 840;
  const H = 340;
  const PAD_L = 52;
  const PAD_R = 26;
  const PAD_T = 24;
  const PAD_B = 38;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const maxX = Math.max(1, series.length);

  const maxCum = Math.max(
    20,
    ...series.map((s) => Math.max(s.inn1Cum ?? 0, s.inn2Cum ?? 0)),
    inn2?.target ?? 0
  );
  const wormYMax = Math.ceil(maxCum / 20) * 20;

  const maxOverR = Math.max(
    8,
    ...series.map((s) => Math.max(s.inn1Runs ?? 0, s.inn2Runs ?? 0))
  );
  const manYMax = Math.ceil(maxOverR / 4) * 4;

  const xAt = (ov: number) => PAD_L + (ov / maxX) * plotW;
  const yWorm = (v: number) => PAD_T + plotH - (v / Math.max(1, wormYMax)) * plotH;
  const yMan = (v: number) => PAD_T + plotH - (v / Math.max(1, manYMax)) * plotH;

  const inn1Worm = [
    { x: xAt(0), y: yWorm(0) },
    ...series
      .filter((s) => s.inn1Cum !== null)
      .map((s) => ({ x: xAt(s.over), y: yWorm(s.inn1Cum!) })),
  ];
  const inn2Worm =
    inn2 && series.some((s) => s.inn2Cum !== null)
      ? [
          { x: xAt(0), y: yWorm(0) },
          ...series
            .filter((s) => s.inn2Cum !== null)
            .map((s) => ({ x: xAt(s.over), y: yWorm(s.inn2Cum!) })),
        ]
      : [];

  // Wagon wheel computations
  const shotEvents = useMemo(
    () => events.filter((e) => Boolean(e.shotZone)),
    [events]
  );

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    match.config.teamA.players.forEach((p) => map.set(p.id, p));
    match.config.teamB.players.forEach((p) => map.set(p.id, p));
    return map;
  }, [match.config.teamA.players, match.config.teamB.players]);

  const wagonData = useMemo(() => {
    const cx = 160;
    const cy = 160;
    const creaseY = 146;
    const rBoundary = 132;

    const buckets = new Map<
      WagonWheelZoneId,
      { runs: number; shots: number; fours: number; sixes: number }
    >();
    WAGON_WHEEL_ZONES.forEach((z) =>
      buckets.set(z.id, { runs: 0, shots: 0, fours: 0, sixes: 0 })
    );

    const lines = shotEvents.map((e, idx) => {
      const zone = e.shotZone!;
      const canon = getWagonWheelZoneForShotZone(zone);
      const def = WAGON_WHEEL_ZONES.find((z) => z.id === canon)!;
      const isSix = e.boundaryType === 'six' || (e.runsOffBat === 6 && !e.isAllRun);
      const isFour = e.boundaryType === 'four' || (e.runsOffBat === 4 && !e.isAllRun);
      const runs = e.runsOffBat > 0 ? e.runsOffBat : Math.max(0, e.extraRuns);

      const b = buckets.get(canon)!;
      b.shots += 1;
      b.runs += runs;
      if (isFour) b.fours += 1;
      if (isSix) b.sixes += 1;

      const baseAngle = SHOT_ZONES.find((z) => z.id === zone)?.angleDeg ?? 180;
      const spread = [0, -7, 7, -12, 12, -4, 4][idx % 7];
      const deg = Math.max(def.startDeg + 4, Math.min(def.endDeg - 4, baseAngle + spread));
      const r = isSix ? rBoundary + 11 : isFour ? rBoundary - 2 : runs >= 2 ? 96 : 58;
      const pt = polarPoint(cx, cy, r, deg);
      return {
        id: e.eventId,
        x2: pt.x,
        y2: pt.y,
        isFour,
        isSix,
        color: isSix ? '#184285' : isFour ? '#0095D9' : '#64748B',
        batter: playerMap.get(e.strikerId)?.shortName ?? 'Batter',
        zoneLabel: getShotZoneLabel(zone),
      };
    });

    const rows = WAGON_WHEEL_ZONES.map((z) => ({
      id: z.id,
      label: z.label,
      ...buckets.get(z.id)!,
    })).sort((a, b) => b.runs - a.runs);

    return { cx, cy, creaseY, rBoundary, lines, rows };
  }, [shotEvents, playerMap]);

  const tickStep = maxX <= 12 ? 1 : maxX <= 24 ? 2 : 5;

  return (
    <div className="rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(15,23,42,0.55)] border border-[#CBD5E1] bg-white text-[#1E293B]">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#184285] via-[#1E4E9C] to-[#0095D9] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
            <SahirEmblem className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#9BD2E9]">
              {brandOrg} · Match Analytics
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold truncate">
              {match.config.title}
            </h2>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/15 border border-white/20">
          {(
            [
              { id: 'worm', label: 'Worm Graph' },
              { id: 'manhattan', label: 'Manhattan (RPO)' },
              { id: 'wagon', label: 'Wagon Wheel' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectGraphTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                graphTab === t.id
                  ? 'bg-white text-[#184285]'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 bg-white">
        {graphTab !== 'wagon' ? (
          series.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#64748B]">
              Score deliveries to render live Worm and Manhattan progression charts.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-5">
                  {inn1 && (
                    <span className="inline-flex items-center gap-2 font-bold text-[#1E293B]">
                      <span className="w-3.5 h-2 rounded bg-[#0095D9]" />
                      {inn1.battingTeam.name} ({inn1.runs}/{inn1.wickets})
                    </span>
                  )}
                  {inn2 && inn2.overs.length > 0 && (
                    <span className="inline-flex items-center gap-2 font-bold text-[#1E293B]">
                      <span className="w-3.5 h-2 rounded bg-[#184285]" />
                      {inn2.battingTeam.name} ({inn2.runs}/{inn2.wickets})
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E14B5A]" />
                    Wicket
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[#64748B]">
                  {graphTab === 'worm' ? 'Cumulative Runs by Over' : 'Runs Per Over'}
                </span>
              </div>

              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto max-h-[420px] select-none"
                role="img"
                aria-label="Broadcast cricket analytics chart"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((frac, i) => {
                  const y = PAD_T + plotH * (1 - frac);
                  const val = Math.round((graphTab === 'worm' ? wormYMax : manYMax) * frac);
                  return (
                    <g key={i}>
                      <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="#E2E8F0" strokeWidth={1} />
                      <text
                        x={PAD_L - 10}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[#64748B] text-[11px] font-mono tabular-nums"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {series.map((s) => {
                  if (s.over !== 1 && s.over !== maxX && s.over % tickStep !== 0) return null;
                  const x =
                    graphTab === 'manhattan'
                      ? PAD_L + ((s.over - 0.5) / maxX) * plotW
                      : xAt(s.over);
                  return (
                    <text
                      key={s.over}
                      x={x}
                      y={H - 12}
                      textAnchor="middle"
                      className="fill-[#64748B] text-[11px] font-mono tabular-nums"
                    >
                      {s.over}
                    </text>
                  );
                })}

                {graphTab === 'worm' && (
                  <>
                    {inn2?.target && inn2.target <= wormYMax && (
                      <g>
                        <line
                          x1={PAD_L}
                          y1={yWorm(inn2.target)}
                          x2={W - PAD_R}
                          y2={yWorm(inn2.target)}
                          stroke="#D97706"
                          strokeWidth={1.5}
                          strokeDasharray="5 4"
                        />
                        <text
                          x={W - PAD_R - 4}
                          y={yWorm(inn2.target) - 6}
                          textAnchor="end"
                          className="fill-[#B45309] text-[11px] font-mono font-bold"
                        >
                          Target {inn2.target}
                        </text>
                      </g>
                    )}

                    {inn1Worm.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#0095D9"
                        strokeWidth={3.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={inn1Worm.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                      />
                    )}
                    {inn2Worm.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#184285"
                        strokeWidth={3.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={inn2Worm.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                      />
                    )}
                    {series.map((s) => (
                      <g key={`w_${s.over}`}>
                        {s.inn1Cum !== null && s.inn1Wkts > 0 && (
                          <circle
                            cx={xAt(s.over)}
                            cy={yWorm(s.inn1Cum)}
                            r={5.5}
                            fill="#E14B5A"
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        )}
                        {s.inn2Cum !== null && s.inn2Wkts > 0 && (
                          <circle
                            cx={xAt(s.over)}
                            cy={yWorm(s.inn2Cum)}
                            r={5.5}
                            fill="#E14B5A"
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        )}
                      </g>
                    ))}
                  </>
                )}

                {graphTab === 'manhattan' && (
                  <>
                    {series.map((s) => {
                      const slotW = plotW / maxX;
                      const hasBoth = inn2 && inn2.overs.length > 0;
                      const barW = hasBoth
                        ? Math.max(6, Math.min(20, slotW * 0.36))
                        : Math.max(8, Math.min(30, slotW * 0.6));
                      const center = PAD_L + (s.over - 0.5) * slotW;
                      const x1 = hasBoth ? center - barW - 1.5 : center - barW / 2;
                      const x2 = center + 1.5;

                      return (
                        <g key={`m_${s.over}`}>
                          {s.inn1Runs !== null && (
                            <>
                              <rect
                                x={x1}
                                y={yMan(s.inn1Runs)}
                                width={barW}
                                height={Math.max(2, PAD_T + plotH - yMan(s.inn1Runs))}
                                rx={3}
                                fill="#0095D9"
                              />
                              {s.inn1Wkts > 0 && (
                                <circle
                                  cx={x1 + barW / 2}
                                  cy={Math.max(PAD_T + 6, yMan(s.inn1Runs) - 8)}
                                  r={4.5}
                                  fill="#E14B5A"
                                />
                              )}
                            </>
                          )}
                          {s.inn2Runs !== null && (
                            <>
                              <rect
                                x={x2}
                                y={yMan(s.inn2Runs)}
                                width={barW}
                                height={Math.max(2, PAD_T + plotH - yMan(s.inn2Runs))}
                                rx={3}
                                fill="#184285"
                              />
                              {s.inn2Wkts > 0 && (
                                <circle
                                  cx={x2 + barW / 2}
                                  cy={Math.max(PAD_T + 6, yMan(s.inn2Runs) - 8)}
                                  r={4.5}
                                  fill="#E14B5A"
                                />
                              )}
                            </>
                          )}
                        </g>
                      );
                    })}
                  </>
                )}
              </svg>
            </div>
          )
        ) : shotEvents.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#64748B]">
            No shot zone data recorded yet for this match. Capture shot zones during scoring to display the broadcast Wagon Wheel.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-5 flex flex-col items-center">
              <svg viewBox="0 0 320 320" className="w-full max-w-[320px] aspect-square">
                <circle cx={wagonData.cx} cy={wagonData.cy} r={wagonData.rBoundary + 14} fill="#F8FAFC" stroke="#E2E8F0" />
                <circle cx={wagonData.cx} cy={wagonData.cy} r={wagonData.rBoundary} fill="#FFFFFF" stroke="#184285" strokeOpacity={0.45} strokeWidth={2} />
                <circle cx={wagonData.cx} cy={wagonData.cy} r={78} fill="none" stroke="#CBD5E1" strokeDasharray="4 4" />
                {WAGON_WHEEL_ZONES.map((z) => {
                  const p = polarPoint(wagonData.cx, wagonData.cy, wagonData.rBoundary, z.startDeg);
                  const pl = polarPoint(wagonData.cx, wagonData.cy, 114, z.midDeg);
                  return (
                    <g key={z.id}>
                      <line x1={wagonData.cx} y1={wagonData.cy} x2={p.x} y2={p.y} stroke="#E2E8F0" />
                      <text x={pl.x} y={pl.y} textAnchor="middle" className="fill-[#94A3B8] text-[7.5px] font-bold">
                        {z.short}
                      </text>
                    </g>
                  );
                })}
                <rect x={wagonData.cx - 6} y={wagonData.cy - 18} width={12} height={36} rx={2} fill="#ECEFF3" stroke="#94A3B8" />
                {wagonData.lines.map((l) => (
                  <g key={l.id}>
                    <line
                      x1={wagonData.cx}
                      y1={wagonData.creaseY}
                      x2={l.x2}
                      y2={l.y2}
                      stroke={l.color}
                      strokeWidth={l.isSix ? 2.8 : l.isFour ? 2.2 : 1.5}
                      strokeLinecap="round"
                      strokeOpacity={0.88}
                    />
                    <circle cx={l.x2} cy={l.y2} r={l.isSix ? 3.5 : 2.6} fill={l.color} stroke="#FFFFFF" strokeWidth={0.9} />
                  </g>
                ))}
              </svg>
              <div className="flex items-center gap-4 text-xs text-[#475569] mt-2">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#0095D9]" /> 4s</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#184285]" /> 6s</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#64748B]" /> 1–3s</span>
              </div>
            </div>

            <div className="md:col-span-7 border border-[#E2E8F0] rounded-xl overflow-hidden">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#ECEFF3] border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    <th className="py-2.5 pl-4 text-left">Fielding Zone</th>
                    <th className="py-2.5 px-2 text-right">Shots</th>
                    <th className="py-2.5 px-2 text-right">Runs</th>
                    <th className="py-2.5 px-2 text-right">4s</th>
                    <th className="py-2.5 pr-4 text-right">6s</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {wagonData.rows.map((r) => (
                    <tr key={r.id} className={r.shots > 0 ? 'bg-white' : 'bg-white/60 text-[#94A3B8]'}>
                      <td className="py-2 pl-4 font-semibold">{r.label}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{r.shots}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-[#184285]">{r.runs}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#0095D9] font-semibold">{r.fours}</td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums text-[#184285] font-semibold">{r.sixes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
