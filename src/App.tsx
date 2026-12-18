import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BrandSettingsModal } from './components/BrandSettingsModal';
import { BroadcastSyncModal } from './components/BroadcastSyncModal';
import {
  DeleteMatchConfirmModal,
  DeleteMatchTarget,
} from './components/DeleteMatchConfirmModal';
import { EventLogView } from './components/EventLogView';
import { HarnessView } from './components/HarnessView';
import {
  HomeDashboardView,
  UnifiedDashboardMatch,
} from './components/HomeDashboardView';
import { MatchSetupModal } from './components/MatchSetupModal';
import { ObsBroadcastOverlay } from './components/ObsBroadcastOverlay';
import { OfflineBackupModal } from './components/OfflineBackupModal';
import { QuickMatchView } from './components/QuickMatchView';
import { RuleTestsView } from './components/RuleTestsView';
import { SavedTeamEditorModal } from './components/SavedTeamEditorModal';
import { ScorecardView } from './components/ScorecardView';
import { ScoreStrip } from './components/ScoreStrip';
import { ScoringConsoleView } from './components/ScoringConsoleView';
import { AppView, TopBar } from './components/TopBar';
import { TournamentView } from './components/TournamentView';
import { loadSavedTeams, saveTeamsLibrary } from './engine/seed';
import {
  getComputedFromSnapshot,
  loadPersistedHistoryState,
  MatchHistoryState,
  matchReducer,
  persistHistoryState,
} from './engine/store';
import {
  loadTournamentsState,
  persistTournamentsState,
  removeOrResetTournamentFixture,
  resolveTournamentBrackets,
  TournamentsStoreState,
} from './engine/tournament';
import { MatchConfig, Team } from './engine/types';
import {
  AppScoringSettings,
  loadAppSettings,
  normalizeAppSettings,
  saveAppSettings,
} from './services/appSettings';
import {
  BrandSettings,
  loadBrandSettings,
  normalizeBrandSettings,
  saveBrandSettings,
} from './services/brandSettings';
import { exportMatchScorecardJson } from './services/exportService';
import {
  AICacheState,
  AICommentaryItem,
  FullWorkspaceBackup,
  getLocalWriteTimestamp,
  getSyncStatusSnapshot,
  idbRead,
  idbWrite,
  loadAICacheSync,
  loadRecentMatchesSync,
  persistAICache,
  persistRecentMatches,
  PostMatchEditorial,
  safeLocalStorageWrite,
  SavedMatchRecord,
  subscribeSyncStatus,
  SyncState,
  upsertRecentMatchRecord,
} from './services/offlineStorage';
import {
  BroadcastPayload,
  BroadcastStingerEvent,
  BroadcastSyncConfig,
  buildDemoBroadcastPayload,
  computeBroadcastMatchState,
  detectStingerFromNewEvent,
  loadBroadcastSyncConfig,
  postToBroadcastChannel,
  RelayConnectionStatus,
  saveBroadcastSnapshotLocal,
  saveBroadcastSyncConfig,
} from './services/broadcastSync';

const ACTIVE_TRN_CTX_KEY = 'overlog_active_trn_ctx_v2';

interface ActiveTournamentContext {
  tournamentId: string;
  fixtureId: string;
}

function loadActiveTournamentContext(): ActiveTournamentContext | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_TRN_CTX_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveTournamentContext;
    if (parsed && parsed.tournamentId && parsed.fixtureId) return parsed;
  } catch {
    // Ignore parse errors
  }
  return null;
}

export default function App() {
  const [history, dispatch] = useReducer(
    matchReducer,
    undefined,
    loadPersistedHistoryState
  );
  const [tournamentsStore, setTournamentsStore] = useState<TournamentsStoreState>(
    loadTournamentsState
  );
  const [activeTrnContext, setActiveTrnContext] =
    useState<ActiveTournamentContext | null>(loadActiveTournamentContext);
  const [aiCache, setAiCache] = useState<AICacheState>(loadAICacheSync);
  const [brandSettings, setBrandSettings] =
    useState<BrandSettings>(loadBrandSettings);
  const [appSettings, setAppSettings] =
    useState<AppScoringSettings>(loadAppSettings);
  const [syncState, setSyncState] = useState<SyncState>(getSyncStatusSnapshot);
  const [activeView, setActiveView] = useState<AppView>('home');
  const [recentMatches, setRecentMatches] = useState<SavedMatchRecord[]>(
    loadRecentMatchesSync
  );
  const [savedTeams, setSavedTeams] = useState<Team[]>(loadSavedTeams);
  const [editingTeamModal, setEditingTeamModal] = useState<{
    open: boolean;
    team: Team | null;
  }>({ open: false, team: null });
  const [duplicateSeedConfig, setDuplicateSeedConfig] =
    useState<MatchConfig | null>(null);
  const [quickMatchOrigin, setQuickMatchOrigin] = useState<AppView>('home');
  const [tournamentCreateTrigger, setTournamentCreateTrigger] =
    useState<number>(0);

  const [showSetup, setShowSetup] = useState<boolean>(false);
  const [showBackupModal, setShowBackupModal] = useState<boolean>(false);
  const [showBrandSettings, setShowBrandSettings] = useState<boolean>(false);
  const [showBroadcastSync, setShowBroadcastSync] = useState<boolean>(false);
  const [matchActionsTrigger, setMatchActionsTrigger] = useState<number>(0);
  const [pendingDeleteTarget, setPendingDeleteTarget] =
    useState<DeleteMatchTarget | null>(null);

  const isObsOverlayMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'obs-overlay';
  }, []);

  const [broadcastSyncConfig, setBroadcastSyncConfig] =
    useState<BroadcastSyncConfig>(() =>
      loadBroadcastSyncConfig(history.present.config.matchId || 'live')
    );
  const [broadcastWsStatus, setBroadcastWsStatus] =
    useState<RelayConnectionStatus>('disconnected');
  const [broadcastWsPeers, setBroadcastWsPeers] = useState<number>(0);
  const [broadcastDemoActive, setBroadcastDemoActive] = useState<boolean>(false);
  const [lastBroadcastPushAt, setLastBroadcastPushAt] = useState<string | null>(null);
  const broadcastWsRef = useRef<WebSocket | null>(null);
  const prevBroadcastEventCountRef = useRef<number>(history.present.events.length);
  const prevBroadcastMatchIdRef = useRef<string>(history.present.config.matchId);

  useEffect(() => subscribeSyncStatus(setSyncState), []);

  // Hydrate offline-first IndexedDB state whenever localStorage is missing, exceeded quota, or stale
  useEffect(() => {
    let cancelled = false;
    const shouldPreferIdb = (
      lsKey: string,
      storeKey: Parameters<typeof idbRead>[0],
      idbUpdatedAt?: string
    ): boolean => {
      if (!window.localStorage.getItem(lsKey)) return true;
      if (!idbUpdatedAt) return false;
      const lsTs = getLocalWriteTimestamp(storeKey);
      if (!lsTs) return false;
      return Date.parse(idbUpdatedAt) > Date.parse(lsTs) + 500;
    };

    (async () => {
      const idbHist = await idbRead<MatchHistoryState>('match_history');
      if (
        !cancelled &&
        idbHist?.data?.present?.config &&
        shouldPreferIdb('overlog_match_state_v2', 'match_history', idbHist.updatedAt)
      ) {
        dispatch({ type: 'RESTORE_HISTORY_STATE', state: idbHist.data });
      }

      const idbRecent = await idbRead<SavedMatchRecord[]>('recent_matches');
      if (
        !cancelled &&
        Array.isArray(idbRecent?.data) &&
        shouldPreferIdb('overlog_recent_matches_v2', 'recent_matches', idbRecent.updatedAt)
      ) {
        setRecentMatches(idbRecent.data);
      }

      const idbTeams = await idbRead<Team[]>('saved_teams');
      if (
        !cancelled &&
        Array.isArray(idbTeams?.data) &&
        shouldPreferIdb('overlog_saved_teams_v2', 'saved_teams', idbTeams.updatedAt)
      ) {
        setSavedTeams(idbTeams.data);
        saveTeamsLibrary(idbTeams.data);
      }

      const idbTrn = await idbRead<TournamentsStoreState>('tournaments');
      if (
        !cancelled &&
        idbTrn?.data?.tournaments?.length &&
        shouldPreferIdb('overlog_tournaments_v2', 'tournaments', idbTrn.updatedAt)
      ) {
        setTournamentsStore({
          ...idbTrn.data,
          tournaments: idbTrn.data.tournaments.map(resolveTournamentBrackets),
        });
      }

      const idbCtx = await idbRead<ActiveTournamentContext | null>('active_tournament_ctx');
      if (
        !cancelled &&
        idbCtx &&
        shouldPreferIdb(ACTIVE_TRN_CTX_KEY, 'active_tournament_ctx', idbCtx.updatedAt)
      ) {
        setActiveTrnContext(idbCtx.data ?? null);
      }

      const idbBrand = await idbRead<BrandSettings>('brand_settings');
      if (
        !cancelled &&
        idbBrand?.data &&
        shouldPreferIdb('overlog_brand_settings_v1', 'brand_settings', idbBrand.updatedAt)
      ) {
        setBrandSettings(normalizeBrandSettings(idbBrand.data));
      }

      const idbApp = await idbRead<AppScoringSettings>('app_settings');
      if (
        !cancelled &&
        idbApp?.data &&
        shouldPreferIdb('overlog_app_settings_v1', 'app_settings', idbApp.updatedAt)
      ) {
        setAppSettings(normalizeAppSettings(idbApp.data));
      }

      const idbAi = await idbRead<AICacheState>('ai_cache');
      if (!cancelled && idbAi?.data?.commentaryByMatch) {
        setAiCache((prev) => ({
          commentaryByMatch: {
            ...idbAi.data.commentaryByMatch,
            ...prev.commentaryByMatch,
          },
          editorialByMatch: {
            ...idbAi.data.editorialByMatch,
            ...prev.editorialByMatch,
          },
        }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    persistHistoryState(history);
  }, [history]);

  useEffect(() => {
    persistRecentMatches(recentMatches);
  }, [recentMatches]);

  // Keep standalone matches archived automatically in recentMatches
  useEffect(() => {
    const isTournamentMatch =
      Boolean(activeTrnContext) &&
      history.present.config.matchId === activeTrnContext?.fixtureId;
    if (isTournamentMatch) return;
    if (
      history.present.events.length === 0 &&
      history.present.config.matchId === 'match_initial'
    ) {
      return;
    }
    setRecentMatches((prev) => upsertRecentMatchRecord(prev, history.present));
  }, [activeTrnContext, history.present]);

  // Refresh savedTeams when returning to Home Dashboard (after Quick Match / Tournament creations)
  useEffect(() => {
    if (activeView === 'home') {
      setSavedTeams(loadSavedTeams());
    }
    if (activeView !== 'tournaments' && tournamentCreateTrigger > 0) {
      setTournamentCreateTrigger(0);
    }
  }, [activeView, tournamentCreateTrigger]);

  useEffect(() => {
    persistTournamentsState(tournamentsStore);
  }, [tournamentsStore]);

  useEffect(() => {
    persistAICache(aiCache);
  }, [aiCache]);

  useEffect(() => {
    if (activeTrnContext) {
      safeLocalStorageWrite(
        ACTIVE_TRN_CTX_KEY,
        'active_tournament_ctx',
        activeTrnContext
      );
    } else {
      try {
        window.localStorage.removeItem(ACTIVE_TRN_CTX_KEY);
      } catch {
        // Ignore storage error
      }
    }
    void idbWrite('active_tournament_ctx', activeTrnContext);
  }, [activeTrnContext]);

  // Synchronize live scoring console changes back to the active tournament fixture
  useEffect(() => {
    if (!activeTrnContext) return;
    if (history.present.config.matchId !== activeTrnContext.fixtureId) return;

    setTournamentsStore((prev) => {
      const targetTrn = prev.tournaments.find(
        (t) => t.id === activeTrnContext.tournamentId
      );
      if (!targetTrn) return prev;
      const targetFix = targetTrn.fixtures.find(
        (f) => f.id === activeTrnContext.fixtureId
      );
      if (!targetFix) return prev;

      if (
        targetFix.events === history.present.events &&
        targetFix.config === history.present.config
      ) {
        return prev;
      }

      const updatedTrn = resolveTournamentBrackets({
        ...targetTrn,
        fixtures: targetTrn.fixtures.map((f) =>
          f.id === activeTrnContext.fixtureId
            ? {
                ...f,
                status:
                  history.present.config.matchEndOverride?.status === 'no_result'
                    ? ('no_result' as const)
                    : ('live' as const),
                config: history.present.config,
                events: history.present.events,
              }
            : f
        ),
      });

      return {
        ...prev,
        tournaments: prev.tournaments.map((t) =>
          t.id === updatedTrn.id ? updatedTrn : t
        ),
      };
    });
  }, [activeTrnContext, history.present.config, history.present.events]);

  // Keyboard shortcuts for Undo (Cmd/Ctrl+Z) & Redo (Cmd/Ctrl+Shift+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          dispatch({ type: 'REDO' });
        } else {
          dispatch({ type: 'UNDO' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const match = useMemo(
    () => getComputedFromSnapshot(history.present),
    [history.present]
  );

  const activeBroadcastRoom =
    broadcastSyncConfig.room.trim() ||
    history.present.config.matchId ||
    'live';

  const buildCurrentBroadcastPayload = (
    stinger: BroadcastStingerEvent | null = null,
    forceDemo = false
  ): BroadcastPayload => {
    if (broadcastDemoActive || forceDemo) {
      const demo = buildDemoBroadcastPayload(
        brandSettings,
        broadcastSyncConfig.graphicMode,
        broadcastSyncConfig.graphTab,
        stinger
      );
      return {
        ...demo,
        channelId: activeBroadcastRoom,
      };
    }
    return {
      version: 1,
      channelId: activeBroadcastRoom,
      sentAt: new Date().toISOString(),
      isDemo: false,
      graphicMode: broadcastSyncConfig.graphicMode,
      graphTab: broadcastSyncConfig.graphTab,
      scorecardInnings: broadcastSyncConfig.scorecardInnings,
      autoStingers: broadcastSyncConfig.autoStingers,
      brandSettings,
      config: history.present.config,
      events: history.present.events,
      pendingStrikerId: history.present.pendingStrikerId,
      pendingNonStrikerId: history.present.pendingNonStrikerId,
      pendingBowlerId: history.present.pendingBowlerId,
      stinger,
    };
  };

  const dispatchBroadcastPayload = (payload: BroadcastPayload) => {
    const room = activeBroadcastRoom;
    saveBroadcastSnapshotLocal(payload);
    postToBroadcastChannel(payload, room);
    const ws = broadcastWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'state', room, payload }));
      } catch {
        // Ignore transient WebSocket send failure
      }
    }
    setLastBroadcastPushAt(payload.sentAt);
  };

  // Manage live WebSocket relay sender connection when enabled
  useEffect(() => {
    if (isObsOverlayMode) return;
    if (!broadcastSyncConfig.wsEnabled || !broadcastSyncConfig.wsUrl.trim()) {
      broadcastWsRef.current?.close();
      broadcastWsRef.current = null;
      setBroadcastWsStatus('disconnected');
      setBroadcastWsPeers(0);
      return;
    }

    let stopped = false;
    let reconnectTimer: number | null = null;
    let ws: WebSocket | null = null;

    const connect = () => {
      if (stopped) return;
      try {
        setBroadcastWsStatus('connecting');
        ws = new WebSocket(broadcastSyncConfig.wsUrl.trim());
        broadcastWsRef.current = ws;
      } catch {
        setBroadcastWsStatus('error');
        return;
      }

      ws.onopen = () => {
        if (stopped) return;
        setBroadcastWsStatus('connected');
        ws?.send(JSON.stringify({ type: 'hello', room: activeBroadcastRoom }));
        dispatchBroadcastPayload(buildCurrentBroadcastPayload(null));
      };

      ws.onmessage = (ev) => {
        if (stopped || typeof ev.data !== 'string') return;
        try {
          const parsed = JSON.parse(ev.data) as { type?: string; peers?: number };
          if (parsed?.type === 'relay:status' && typeof parsed.peers === 'number') {
            setBroadcastWsPeers(parsed.peers);
          }
        } catch {
          // Ignore non-JSON relay messages
        }
      };

      ws.onerror = () => {
        if (!stopped) setBroadcastWsStatus('error');
      };

      ws.onclose = () => {
        if (stopped) return;
        setBroadcastWsStatus('disconnected');
        setBroadcastWsPeers(0);
        reconnectTimer = window.setTimeout(connect, 3000);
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
      broadcastWsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isObsOverlayMode, broadcastSyncConfig.wsEnabled, broadcastSyncConfig.wsUrl, activeBroadcastRoom]);

  // Auto-push state updates and trigger boundary/wicket stingers on live deliveries
  useEffect(() => {
    if (isObsOverlayMode) return;
    if (!broadcastSyncConfig.autoPush) return;

    const matchChanged =
      prevBroadcastMatchIdRef.current !== history.present.config.matchId;
    const prevCount = prevBroadcastEventCountRef.current;
    prevBroadcastMatchIdRef.current = history.present.config.matchId;
    prevBroadcastEventCountRef.current = history.present.events.length;

    let stinger: BroadcastStingerEvent | null = null;
    if (
      !broadcastDemoActive &&
      !matchChanged &&
      broadcastSyncConfig.autoStingers &&
      history.present.events.length === prevCount + 1
    ) {
      const latestEv = history.present.events[history.present.events.length - 1];
      stinger = detectStingerFromNewEvent(latestEv, match);
    }

    dispatchBroadcastPayload(buildCurrentBroadcastPayload(stinger));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isObsOverlayMode,
    history.present,
    brandSettings,
    broadcastDemoActive,
    activeBroadcastRoom,
    broadcastSyncConfig.autoPush,
    broadcastSyncConfig.autoStingers,
    broadcastSyncConfig.graphicMode,
    broadcastSyncConfig.graphTab,
    broadcastSyncConfig.scorecardInnings,
  ]);

  const tournamentContextBanner = useMemo(() => {
    if (!activeTrnContext) return null;
    if (history.present.config.matchId !== activeTrnContext.fixtureId) {
      return null;
    }
    const trn = tournamentsStore.tournaments.find(
      (t) => t.id === activeTrnContext.tournamentId
    );
    const fix = trn?.fixtures.find((f) => f.id === activeTrnContext.fixtureId);
    if (!trn || !fix) return null;
    return {
      tournamentName: trn.name,
      fixtureLabel: `#${fix.matchNumber} · ${fix.label}`,
    };
  }, [activeTrnContext, history.present.config.matchId, tournamentsStore]);

  const handleAddAiCommentary = (matchId: string, item: AICommentaryItem) => {
    setAiCache((prev) => {
      const existing = prev.commentaryByMatch[matchId] ?? [];
      if (existing.some((e) => e.eventId === item.eventId)) return prev;
      return {
        ...prev,
        commentaryByMatch: {
          ...prev.commentaryByMatch,
          [matchId]: [item, ...existing].slice(0, 30),
        },
      };
    });
  };

  const handleSaveEditorial = (editorial: PostMatchEditorial) => {
    setAiCache((prev) => ({
      ...prev,
      editorialByMatch: {
        ...prev.editorialByMatch,
        [editorial.matchId]: editorial,
      },
    }));
  };

  const handleRestoreWorkspaceBackup = (backup: FullWorkspaceBackup) => {
    if (Array.isArray(backup.savedTeams)) {
      saveTeamsLibrary(backup.savedTeams);
      setSavedTeams(backup.savedTeams);
    }
    if (Array.isArray(backup.recentMatches)) {
      setRecentMatches(backup.recentMatches);
      persistRecentMatches(backup.recentMatches);
    }
    if (backup.matchHistory?.present?.config) {
      dispatch({ type: 'RESTORE_HISTORY_STATE', state: backup.matchHistory });
    }
    if (backup.tournaments?.tournaments) {
      const nextStore: TournamentsStoreState = {
        ...backup.tournaments,
        tournaments: backup.tournaments.tournaments.map(resolveTournamentBrackets),
      };
      setTournamentsStore(nextStore);
      persistTournamentsState(nextStore);
    }
    setActiveTrnContext(backup.activeTournamentContext ?? null);
    if (backup.aiCache?.commentaryByMatch) {
      setAiCache(backup.aiCache);
      persistAICache(backup.aiCache);
    }
    if (backup.brandSettings) {
      const normalizedBrand = normalizeBrandSettings(backup.brandSettings);
      setBrandSettings(normalizedBrand);
      saveBrandSettings(normalizedBrand);
    }
    if (backup.appSettings) {
      const normalizedApp = normalizeAppSettings(backup.appSettings);
      setAppSettings(normalizedApp);
      saveAppSettings(normalizedApp);
    }
  };

  const handleExportJson = () => {
    exportMatchScorecardJson(
      match,
      history.present.events,
      aiCache.editorialByMatch[match.config.matchId] ?? null,
      brandSettings
    );
  };

  const handleStartNextInnings = () => {
    const nextInn = match.activeInningsNumber + 1;
    dispatch({ type: 'START_NEXT_INNINGS', inningsNumber: nextInn });
  };

  const handleOpenDashboardMatch = (
    item: UnifiedDashboardMatch,
    targetView: 'console' | 'scorecard'
  ) => {
    if (item.source === 'tournament' && item.tournamentId && item.fixtureId) {
      setActiveTrnContext({
        tournamentId: item.tournamentId,
        fixtureId: item.fixtureId,
      });
    } else {
      setActiveTrnContext(null);
    }

    if (history.present.config.matchId !== item.matchId) {
      dispatch({
        type: 'LOAD_SCENARIO',
        config: item.config,
        events: item.events,
        label: `Loaded ${item.config.title}`,
        strikerId: null,
        nonStrikerId: null,
        bowlerId: null,
      });
    }
    setActiveView(targetView);
  };

  const buildActiveMatchDeleteTarget = (): DeleteMatchTarget => {
    const cfg = match.config;
    const inn1 = match.inningsMap[1];
    const inn2 = match.inningsMap[2];
    const getTeamScore = (teamId: string): string | null => {
      if (inn1?.battingTeam.id === teamId) {
        return `${inn1.runs}/${inn1.wickets} (${inn1.oversDisplay})`;
      }
      if (
        inn2?.battingTeam.id === teamId &&
        (inn2.legalBalls > 0 || inn2.runs > 0 || inn2.wickets > 0)
      ) {
        return `${inn2.runs}/${inn2.wickets} (${inn2.oversDisplay})`;
      }
      return null;
    };

    const statusLabel: DeleteMatchTarget['statusLabel'] =
      match.status === 'no_result'
        ? 'NO RESULT'
        : match.status === 'completed'
          ? 'COMPLETED'
          : history.present.events.length > 0
            ? 'LIVE'
            : 'UPCOMING';

    const linkedTrn =
      activeTrnContext && cfg.matchId === activeTrnContext.fixtureId
        ? tournamentsStore.tournaments.find(
            (t) => t.id === activeTrnContext.tournamentId
          )
        : undefined;
    const linkedFix = linkedTrn?.fixtures.find(
      (f) => f.id === activeTrnContext?.fixtureId
    );
    const isKnockout = linkedFix
      ? linkedFix.stage !== 'league' &&
        linkedFix.stage !== 'group_a' &&
        linkedFix.stage !== 'group_b'
      : false;
    const isCustom = Boolean(linkedFix?.isCustom);

    return {
      matchId: cfg.matchId,
      title: cfg.title,
      subtitle:
        linkedTrn && linkedFix
          ? `${linkedTrn.name} · Match ${linkedFix.matchNumber} · ${linkedFix.label}`
          : `${cfg.format} · ${cfg.venue || 'Active Match'}`,
      teamA: {
        name: cfg.teamA.name,
        shortCode: cfg.teamA.shortCode,
        color: cfg.teamA.color,
        score: getTeamScore(cfg.teamA.id),
      },
      teamB: {
        name: cfg.teamB.name,
        shortCode: cfg.teamB.shortCode,
        color: cfg.teamB.color,
        score: getTeamScore(cfg.teamB.id),
      },
      statusLabel,
      resultText: match.resultText,
      ballCount: history.present.events.length,
      source: linkedTrn && linkedFix ? 'tournament' : 'standalone',
      tournamentContext:
        linkedTrn && linkedFix
          ? {
              tournamentId: linkedTrn.id,
              tournamentName: linkedTrn.name,
              fixtureId: linkedFix.id,
              fixtureLabel: `Match ${linkedFix.matchNumber} · ${linkedFix.label}`,
              isKnockout,
              isCustom,
              willRemoveFixture: isCustom,
            }
          : undefined,
    };
  };

  const handleConfirmDeleteMatch = (target: DeleteMatchTarget) => {
    setPendingDeleteTarget(null);

    // Clean up AI commentary and post-match editorial cache for this match
    setAiCache((prev) => {
      if (
        !(target.matchId in prev.commentaryByMatch) &&
        !(target.matchId in prev.editorialByMatch)
      ) {
        return prev;
      }
      const nextCommentary = { ...prev.commentaryByMatch };
      const nextEditorial = { ...prev.editorialByMatch };
      delete nextCommentary[target.matchId];
      delete nextEditorial[target.matchId];
      return {
        commentaryByMatch: nextCommentary,
        editorialByMatch: nextEditorial,
      };
    });

    // Clean up standalone recent match archive record if present
    setRecentMatches((prev) => prev.filter((r) => r.matchId !== target.matchId));

    const isActiveMatch = history.present.config.matchId === target.matchId;

    if (target.source === 'tournament' && target.tournamentContext) {
      const { tournamentId, fixtureId } = target.tournamentContext;
      setTournamentsStore((prev) => ({
        ...prev,
        tournaments: prev.tournaments.map((trn) =>
          trn.id === tournamentId
            ? removeOrResetTournamentFixture(trn, fixtureId).tournament
            : trn
        ),
      }));

      if (
        isActiveMatch ||
        activeTrnContext?.fixtureId === fixtureId
      ) {
        setActiveTrnContext(null);
        dispatch({ type: 'DISCARD_MATCH', matchId: target.matchId });
        if (
          activeView === 'console' ||
          activeView === 'scorecard' ||
          activeView === 'events' ||
          activeView === 'harness'
        ) {
          setActiveView('tournaments');
        }
      }
      return;
    }

    if (isActiveMatch) {
      setActiveTrnContext(null);
      dispatch({ type: 'DISCARD_MATCH', matchId: target.matchId });
      if (
        activeView === 'console' ||
        activeView === 'scorecard' ||
        activeView === 'events' ||
        activeView === 'harness'
      ) {
        setActiveView('home');
      }
    }
  };

  const handleSaveSavedTeam = (teamToSave: Team) => {
    setSavedTeams((prev) => {
      const exists = prev.some((t) => t.id === teamToSave.id);
      const next = exists
        ? prev.map((t) => (t.id === teamToSave.id ? teamToSave : t))
        : [...prev, teamToSave];
      saveTeamsLibrary(next);
      return next;
    });
    setEditingTeamModal({ open: false, team: null });
  };

  const handleDeleteSavedTeam = (teamId: string) => {
    setSavedTeams((prev) => {
      const next = prev.filter((t) => t.id !== teamId);
      saveTeamsLibrary(next);
      return next;
    });
    setEditingTeamModal({ open: false, team: null });
  };

  const openQuickMatchFrom = (origin: AppView, seed: MatchConfig | null = null) => {
    setQuickMatchOrigin(origin);
    setDuplicateSeedConfig(seed);
    setActiveView('quick_match');
  };

  const handleUpdateBroadcastSyncConfig = (patch: Partial<BroadcastSyncConfig>) => {
    setBroadcastSyncConfig((prev) => {
      const next = { ...prev, ...patch };
      saveBroadcastSyncConfig(next);
      return next;
    });
  };

  const handleTriggerTestStinger = (type: 'FOUR' | 'SIX' | 'WICKET') => {
    const activeInn = broadcastDemoActive
      ? computeBroadcastMatchState(buildDemoBroadcastPayload(brandSettings)).activeInnings
      : match.activeInnings;

    const striker = activeInn.batters.find((b) => b.isAtCrease && b.isOnStrike);
    const bowler = activeInn.bowlers.find((bw) => bw.isCurrentBowler);
    const stinger: BroadcastStingerEvent =
      type === 'WICKET'
        ? {
            id: `stg_test_${Date.now()}`,
            type: 'WICKET',
            title: 'WICKET!',
            subtitle: `${striker?.player.name ?? 'Batter'} · Caught${
              bowler ? ` · b ${bowler.player.shortName}` : ''
            }`,
            batterName: striker?.player.shortName,
            bowlerName: bowler?.player.shortName,
            teamColor: activeInn.bowlingTeam.color,
            triggeredAt: new Date().toISOString(),
          }
        : type === 'SIX'
          ? {
              id: `stg_test_${Date.now()}`,
              type: 'SIX',
              title: 'MAXIMUM! 6',
              subtitle: `${striker?.player.name ?? 'Batter'} clears the boundary!`,
              batterName: striker?.player.shortName,
              bowlerName: bowler?.player.shortName,
              teamColor: activeInn.battingTeam.color,
              triggeredAt: new Date().toISOString(),
            }
          : {
              id: `stg_test_${Date.now()}`,
              type: 'FOUR',
              title: 'FOUR!',
              subtitle: `${striker?.player.name ?? 'Batter'} crunches it through the gap!`,
              batterName: striker?.player.shortName,
              bowlerName: bowler?.player.shortName,
              teamColor: activeInn.battingTeam.color,
              triggeredAt: new Date().toISOString(),
            };
    dispatchBroadcastPayload(buildCurrentBroadcastPayload(stinger));
  };

  if (isObsOverlayMode) {
    return <ObsBroadcastOverlay />;
  }

  return (
    <div className="min-h-[100dvh] flex flex-col broadcast-canvas text-[#1E293B] overflow-x-clip">
      {activeView !== 'quick_match' && (
        <TopBar
          activeView={activeView}
          syncState={syncState}
          brandSettings={brandSettings}
          hideHeaderBar={activeView === 'home' || activeView === 'tournaments'}
          onSelectView={setActiveView}
          onOpenMatchActions={() => {
            setActiveView('console');
            setMatchActionsTrigger((n) => n + 1);
          }}
          onOpenMatchSettings={() => setShowSetup(true)}
          onOpenQuickMatch={() => openQuickMatchFrom(activeView, null)}
          onOpenBackup={() => setShowBackupModal(true)}
          onOpenBrandSettings={() => setShowBrandSettings(true)}
          onOpenBroadcastSync={() => setShowBroadcastSync(true)}
        />
      )}

      {(activeView === 'harness' || activeView === 'tests') && (
        <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E2E8F0] rounded-xl shadow-xs max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveView('tests')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'tests'
                  ? 'bg-[#184285] text-white'
                  : 'text-[#475569] hover:text-[#184285]'
              }`}
            >
              Rule Tests
            </button>
            <button
              type="button"
              onClick={() => setActiveView('harness')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'harness'
                  ? 'bg-[#184285] text-white'
                  : 'text-[#475569] hover:text-[#184285]'
              }`}
            >
              Engine Harness
            </button>
          </div>
        </div>
      )}

      {(activeView === 'harness' || activeView === 'events') && (
        <ScoreStrip
          match={match}
          undoCount={history.past.length}
          redoCount={history.future.length}
          lastActionLabel={history.lastActionLabel}
          onUndo={() => dispatch({ type: 'UNDO' })}
          onRedo={() => dispatch({ type: 'REDO' })}
          onReset={() => {
            setActiveTrnContext(null);
            dispatch({ type: 'RESET_MATCH' });
          }}
          onExportJson={handleExportJson}
          onOpenSetup={() => setShowSetup(true)}
          onSelectInnings={(n) =>
            dispatch({ type: 'SET_ACTIVE_INNINGS', inningsNumber: n })
          }
          onStartSecondInnings={handleStartNextInnings}
          onStartSuperOver={() => dispatch({ type: 'START_SUPER_OVER' })}
          onResolveTieSplitPoints={() =>
            dispatch({ type: 'RESOLVE_TIE_SPLIT_POINTS' })
          }
        />
      )}

      <main className="flex-1 min-w-0">
        {activeView === 'home' && (
          <HomeDashboardView
            currentConfig={history.present.config}
            currentEvents={history.present.events}
            recentMatches={recentMatches}
            tournamentsStore={tournamentsStore}
            savedTeams={savedTeams}
            activeTournamentContext={activeTrnContext}
            aiCache={aiCache}
            brandSettings={brandSettings}
            syncState={syncState}
            onStartQuickMatch={() => openQuickMatchFrom('home', null)}
            onDuplicateMatchSettings={(cfg) => openQuickMatchFrom('home', cfg)}
            onResumeMatch={(item) => handleOpenDashboardMatch(item, 'console')}
            onOpenScorecard={(item) =>
              handleOpenDashboardMatch(item, 'scorecard')
            }
            onRequestDeleteMatch={setPendingDeleteTarget}
            onOpenTournament={(tournamentId) => {
              setTournamentsStore((prev) => ({
                ...prev,
                activeTournamentId: tournamentId,
              }));
              setActiveView('tournaments');
            }}
            onCreateTournament={() => {
              setActiveView('tournaments');
              setTournamentCreateTrigger((n) => n + 1);
            }}
            onEditTeam={(team) => setEditingTeamModal({ open: true, team })}
            onCreateTeam={() =>
              setEditingTeamModal({ open: true, team: null })
            }
            onOpenTournamentsView={() => setActiveView('tournaments')}
            onOpenConsoleView={() => setActiveView('console')}
            onOpenEngineLab={() => setActiveView('tests')}
            onOpenSettings={() => setShowSetup(true)}
            onOpenBrandSettings={() => setShowBrandSettings(true)}
            onOpenBackup={() => setShowBackupModal(true)}
            onOpenBroadcastSync={() => setShowBroadcastSync(true)}
          />
        )}

        {activeView === 'tournaments' && (
          <TournamentView
            store={tournamentsStore}
            activeScoringFixtureId={activeTrnContext?.fixtureId ?? null}
            aiCache={aiCache}
            brandSettings={brandSettings}
            onSaveEditorial={handleSaveEditorial}
            onOpenBackup={() => setShowBackupModal(true)}
            onUpdateStore={setTournamentsStore}
            externalOpenCreateKey={tournamentCreateTrigger}
            onBackToHome={() => setActiveView('home')}
            onRequestDeleteMatch={setPendingDeleteTarget}
            onLaunchFixtureToConsole={({
              tournamentId,
              fixtureId,
              config,
              events,
              strikerId,
              nonStrikerId,
              bowlerId,
            }) => {
              setActiveTrnContext({ tournamentId, fixtureId });
              dispatch({
                type: 'LOAD_SCENARIO',
                config,
                events,
                label: `Loaded ${config.title}`,
                strikerId,
                nonStrikerId,
                bowlerId,
              });
              setActiveView('console');
            }}
            onOpenCompletedFixtureScorecard={({
              tournamentId,
              fixtureId,
              config,
              events,
            }) => {
              setActiveTrnContext({ tournamentId, fixtureId });
              dispatch({
                type: 'LOAD_SCENARIO',
                config,
                events,
                label: `Loaded scorecard ${config.title}`,
              });
              setActiveView('scorecard');
            }}
          />
        )}

        {activeView === 'console' && (
          <ScoringConsoleView
            match={match}
            allEvents={history.present.events}
            undoCount={history.past.length}
            redoCount={history.future.length}
            lastActionLabel={history.lastActionLabel}
            pendingStrikerId={history.present.pendingStrikerId}
            pendingNonStrikerId={history.present.pendingNonStrikerId}
            pendingBowlerId={history.present.pendingBowlerId}
            externalOpenActionsKey={matchActionsTrigger}
            appSettings={appSettings}
            tournamentContext={tournamentContextBanner}
            onBackToTournament={() => setActiveView('tournaments')}
            aiCommentaryFeed={aiCache.commentaryByMatch[match.config.matchId] ?? []}
            onAddAiCommentary={handleAddAiCommentary}
            onRecordDelivery={(payload) =>
              dispatch({ type: 'RECORD_DELIVERY', payload })
            }
            onEditEvent={(
              eventId,
              patch,
              recomputeDownstreamStrike,
              moveToInningsIndex
            ) =>
              dispatch({
                type: 'EDIT_EVENT',
                eventId,
                patch,
                recomputeDownstreamStrike,
                moveToInningsIndex,
              })
            }
            onInsertEvent={(params) =>
              dispatch({ type: 'INSERT_EVENT', ...params })
            }
            onDeleteEvent={(eventId, recomputeDownstreamStrike) =>
              dispatch({
                type: 'DELETE_EVENT',
                eventId,
                recomputeDownstreamStrike,
              })
            }
            onUpdateTeamLineup={(params) =>
              dispatch({ type: 'UPDATE_TEAM_LINEUP', ...params })
            }
            onUndo={() => dispatch({ type: 'UNDO' })}
            onRedo={() => dispatch({ type: 'REDO' })}
            onSwapStrike={() => dispatch({ type: 'SWAP_STRIKE' })}
            onSelectBowler={(bowlerId) =>
              dispatch({ type: 'SELECT_BOWLER', bowlerId })
            }
            onSelectBatters={(strikerId, nonStrikerId) =>
              dispatch({ type: 'SELECT_BATTERS', strikerId, nonStrikerId })
            }
            onSelectInnings={(inningsNumber) =>
              dispatch({ type: 'SET_ACTIVE_INNINGS', inningsNumber })
            }
            onSetDlsOverride={(dlsOverride) =>
              dispatch({ type: 'SET_DLS_OVERRIDE', dlsOverride })
            }
            onStartNextInnings={handleStartNextInnings}
            onStartSuperOver={() => dispatch({ type: 'START_SUPER_OVER' })}
            onEndInningsEarly={(inningsNumber, reason, note) =>
              dispatch({
                type: 'END_INNINGS_EARLY',
                inningsNumber,
                reason,
                note,
              })
            }
            onResolveTieSplitPoints={() =>
              dispatch({ type: 'RESOLVE_TIE_SPLIT_POINTS' })
            }
            onFinishMatch={(outcome, winnerTeamId, reasonText) =>
              dispatch({
                type: 'FINISH_MATCH',
                outcome,
                winnerTeamId,
                reasonText,
              })
            }
            onActivateSubstitute={(teamId, substituteId) =>
              dispatch({ type: 'ACTIVATE_SUBSTITUTE', teamId, substituteId })
            }
            onAddSquadPlayer={(teamId, player) =>
              dispatch({ type: 'ADD_SQUAD_PLAYER', teamId, player })
            }
            onOpenScorecard={() => setActiveView('scorecard')}
            onOpenMatchSettings={() => setShowSetup(true)}
            onOpenQuickMatch={() => setActiveView('quick_match')}
            onDeleteMatch={() =>
              setPendingDeleteTarget(buildActiveMatchDeleteTarget())
            }
            onOpenBroadcastSync={() => setShowBroadcastSync(true)}
          />
        )}

        {activeView === 'quick_match' && (
          <QuickMatchView
            currentConfig={history.present.config}
            seedConfig={duplicateSeedConfig}
            onStartMatch={({ config, strikerId, nonStrikerId, bowlerId }) => {
              setActiveTrnContext(null);
              setDuplicateSeedConfig(null);
              dispatch({
                type: 'START_CUSTOM_MATCH',
                config,
                strikerId,
                nonStrikerId,
                bowlerId,
              });
              setActiveView('console');
            }}
            onCancel={() => {
              setDuplicateSeedConfig(null);
              setActiveView(
                quickMatchOrigin === 'quick_match' ? 'home' : quickMatchOrigin
              );
            }}
          />
        )}

        {activeView === 'scorecard' && (
          <ScorecardView
            match={match}
            events={history.present.events}
            editorial={aiCache.editorialByMatch[match.config.matchId] ?? null}
            brandSettings={brandSettings}
            appSettings={appSettings}
            onSaveEditorial={handleSaveEditorial}
            onOpenBackup={() => setShowBackupModal(true)}
            onOpenBrandSettings={() => setShowBrandSettings(true)}
            onOpenMatchSettings={() => setShowSetup(true)}
            onBackToScore={() => setActiveView('console')}
            onCloseInnings={(inningsNumber, reason, note) =>
              dispatch({
                type: 'END_INNINGS_EARLY',
                inningsNumber,
                reason,
                note,
              })
            }
            onStartNextInnings={handleStartNextInnings}
            onStartSuperOver={() => dispatch({ type: 'START_SUPER_OVER' })}
            onEndMatch={(outcome, winnerTeamId, reasonText) =>
              dispatch({
                type: 'FINISH_MATCH',
                outcome,
                winnerTeamId,
                reasonText,
              })
            }
            onOpenBroadcastSync={() => setShowBroadcastSync(true)}
          />
        )}

        {activeView === 'events' && (
          <EventLogView
            match={match}
            events={history.present.events}
            onEditEvent={(
              eventId,
              patch,
              recomputeDownstreamStrike,
              moveToInningsIndex
            ) =>
              dispatch({
                type: 'EDIT_EVENT',
                eventId,
                patch,
                recomputeDownstreamStrike,
                moveToInningsIndex,
              })
            }
            onInsertEvent={(params) =>
              dispatch({ type: 'INSERT_EVENT', ...params })
            }
            onDeleteEvent={(eventId, recomputeDownstreamStrike) =>
              dispatch({
                type: 'DELETE_EVENT',
                eventId,
                recomputeDownstreamStrike,
              })
            }
            onRewindToCount={(count) =>
              dispatch({ type: 'JUMP_TO_EVENT_COUNT', count })
            }
          />
        )}

        {activeView === 'harness' && (
          <HarnessView
            match={match}
            pendingStrikerId={history.present.pendingStrikerId}
            pendingNonStrikerId={history.present.pendingNonStrikerId}
            pendingBowlerId={history.present.pendingBowlerId}
            onRecordDelivery={(payload) =>
              dispatch({ type: 'RECORD_DELIVERY', payload })
            }
            onSwapStrike={() => dispatch({ type: 'SWAP_STRIKE' })}
            onSelectBowler={(bowlerId) =>
              dispatch({ type: 'SELECT_BOWLER', bowlerId })
            }
            onSelectBatters={(strikerId, nonStrikerId) =>
              dispatch({ type: 'SELECT_BATTERS', strikerId, nonStrikerId })
            }
            onStartSecondInnings={handleStartNextInnings}
            onStartSuperOver={() => dispatch({ type: 'START_SUPER_OVER' })}
            onCompleteOver={(bowlerId) =>
              dispatch({ type: 'COMPLETE_OVER', bowlerId })
            }
            onInspectOverEvents={() => setActiveView('events')}
          />
        )}

        {activeView === 'tests' && <RuleTestsView />}
      </main>

      {showSetup && (
        <MatchSetupModal
          config={history.present.config}
          appSettings={appSettings}
          syncState={syncState}
          onUpdateAppSettings={(next) => {
            setAppSettings(next);
            saveAppSettings(next);
          }}
          onOpenBrandSettings={() => setShowBrandSettings(true)}
          onOpenBackup={() => setShowBackupModal(true)}
          onDeleteMatch={
            history.present.config.matchId !== 'match_initial' ||
            history.present.events.length > 0 ||
            Boolean(activeTrnContext)
              ? () => setPendingDeleteTarget(buildActiveMatchDeleteTarget())
              : undefined
          }
          onClose={() => setShowSetup(false)}
          onApplyConfig={(config) =>
            dispatch({ type: 'UPDATE_CONFIG', config })
          }
        />
      )}

      {pendingDeleteTarget && (
        <DeleteMatchConfirmModal
          target={pendingDeleteTarget}
          onCancel={() => setPendingDeleteTarget(null)}
          onConfirm={handleConfirmDeleteMatch}
        />
      )}

      {showBackupModal && (
        <OfflineBackupModal
          matchHistory={history}
          recentMatches={recentMatches}
          savedTeams={savedTeams}
          tournaments={tournamentsStore}
          activeTournamentContext={activeTrnContext}
          aiCache={aiCache}
          brandSettings={brandSettings}
          appSettings={appSettings}
          syncState={syncState}
          onRestoreBackup={handleRestoreWorkspaceBackup}
          onClose={() => setShowBackupModal(false)}
        />
      )}

      {showBrandSettings && (
        <BrandSettingsModal
          settings={brandSettings}
          onSave={(next) => {
            setBrandSettings(next);
            saveBrandSettings(next);
          }}
          onClose={() => setShowBrandSettings(false)}
        />
      )}

      {editingTeamModal.open && (
        <SavedTeamEditorModal
          team={editingTeamModal.team}
          onSave={handleSaveSavedTeam}
          onDelete={handleDeleteSavedTeam}
          onClose={() => setEditingTeamModal({ open: false, team: null })}
        />
      )}

      {showBroadcastSync && (
        <BroadcastSyncModal
          match={match}
          syncConfig={broadcastSyncConfig}
          wsStatus={broadcastWsStatus}
          wsPeers={broadcastWsPeers}
          lastPushedAt={lastBroadcastPushAt}
          demoActive={broadcastDemoActive}
          currentPayload={buildCurrentBroadcastPayload(null)}
          onUpdateSyncConfig={handleUpdateBroadcastSyncConfig}
          onPushNow={() =>
            dispatchBroadcastPayload(buildCurrentBroadcastPayload(null))
          }
          onSendTestUpdate={() => {
            const hasLiveEvents = history.present.events.length > 0;
            const testPayload = buildCurrentBroadcastPayload(
              {
                id: `stg_test_update_${Date.now()}`,
                type: 'FOUR',
                title: 'SYNC TEST',
                subtitle: `Live feed connected to room "${activeBroadcastRoom}"`,
                triggeredAt: new Date().toISOString(),
              },
              !hasLiveEvents
            );
            dispatchBroadcastPayload(testPayload);
          }}
          onToggleDemo={() => setBroadcastDemoActive((v) => !v)}
          onTriggerTestStinger={handleTriggerTestStinger}
          onImportBroadcastPayload={(imported) => {
            setBroadcastDemoActive(false);
            dispatch({
              type: 'LOAD_SCENARIO',
              config: imported.config,
              events: imported.events,
              label: `Loaded broadcast ${imported.config.title}`,
              strikerId: imported.pendingStrikerId ?? null,
              nonStrikerId: imported.pendingNonStrikerId ?? null,
              bowlerId: imported.pendingBowlerId ?? null,
            });
            dispatchBroadcastPayload(imported);
          }}
          onClose={() => setShowBroadcastSync(false)}
        />
      )}
    </div>
  );
}
