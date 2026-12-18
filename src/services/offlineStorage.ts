import { MatchHistoryState, MatchSnapshot } from '../engine/store';
import { TournamentsStoreState } from '../engine/tournament';
import { DeliveryEvent, MatchConfig, Team } from '../engine/types';
import { AppScoringSettings } from './appSettings';
import { BrandSettings } from './brandSettings';

const DB_NAME = 'overlog_offline_db_v2';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

export type OfflineStoreKey =
  | 'match_history'
  | 'recent_matches'
  | 'saved_teams'
  | 'tournaments'
  | 'active_tournament_ctx'
  | 'ai_cache'
  | 'brand_settings'
  | 'app_settings';

export interface StoredRecord<T> {
  key: OfflineStoreKey;
  updatedAt: string;
  data: T;
}

export interface AICommentaryItem {
  id: string;
  eventId: string;
  inningsNumber: number;
  overLabel: string;
  ballCode: string;
  headline: string;
  line: string;
  momentType: string;
  createdAt: string;
}

export interface PostMatchEditorial {
  matchId: string;
  eventCount: number;
  headline: string;
  summaryParagraphs: string[];
  keyMoments: string[];
  playerOfTheMatch: {
    playerName: string;
    teamShortCode: string;
    performanceLine: string;
    rationale: string;
  };
  generatedAt: string;
}

export interface AICacheState {
  commentaryByMatch: Record<string, AICommentaryItem[]>;
  editorialByMatch: Record<string, PostMatchEditorial>;
}

const AI_CACHE_LS_KEY = 'overlog_ai_cache_v2';
const LS_TIMESTAMPS_KEY = 'overlog_ls_timestamps_v1';
const SYNC_CHANNEL_NAME = 'overlog_local_sync_v2';

export type SyncStatus = 'saved_locally' | 'syncing' | 'synced';

export interface SyncState {
  status: SyncStatus;
  isOnline: boolean;
  idbActive: boolean;
  swReady: boolean;
  lastSavedAt: string | null;
}

type SyncListener = (state: SyncState) => void;

const syncListeners = new Set<SyncListener>();
let activeWrites = 0;
let settleTimer: ReturnType<typeof setTimeout> | null = null;
let syncInitialized = false;
let syncChannel: BroadcastChannel | null = null;

let currentSyncState: SyncState = {
  status:
    typeof navigator !== 'undefined' && !navigator.onLine
      ? 'saved_locally'
      : 'synced',
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  idbActive: typeof window !== 'undefined' && 'indexedDB' in window,
  swReady:
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    Boolean(navigator.serviceWorker.controller),
  lastSavedAt: null,
};

function notifySyncListeners(): void {
  const snapshot = { ...currentSyncState };
  syncListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore subscriber error
    }
  });
}

function computeResolvedStatus(isOnline: boolean, idbActive: boolean): SyncStatus {
  if (activeWrites > 0) return 'syncing';
  if (!isOnline || !idbActive) return 'saved_locally';
  return 'synced';
}

export function setServiceWorkerReady(ready: boolean): void {
  if (currentSyncState.swReady === ready) return;
  currentSyncState = {
    ...currentSyncState,
    swReady: ready,
  };
  notifySyncListeners();
}

function initSyncEnvironment(): void {
  if (syncInitialized || typeof window === 'undefined') return;
  syncInitialized = true;

  if ('BroadcastChannel' in window) {
    try {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannel.onmessage = () => {
        currentSyncState = {
          ...currentSyncState,
          lastSavedAt: new Date().toISOString(),
          status: computeResolvedStatus(
            currentSyncState.isOnline,
            currentSyncState.idbActive
          ),
        };
        notifySyncListeners();
      };
    } catch {
      syncChannel = null;
    }
  }

  if ('serviceWorker' in navigator) {
    if (navigator.serviceWorker.controller) {
      currentSyncState.swReady = true;
    }
    navigator.serviceWorker.ready
      .then(() => {
        setServiceWorkerReady(true);
      })
      .catch(() => {
        // Ignore if SW registration is unavailable
      });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      setServiceWorkerReady(true);
    });
  }

  window.addEventListener('online', () => {
    currentSyncState = {
      ...currentSyncState,
      isOnline: true,
      status: computeResolvedStatus(true, currentSyncState.idbActive),
    };
    notifySyncListeners();
  });

  window.addEventListener('offline', () => {
    currentSyncState = {
      ...currentSyncState,
      isOnline: false,
      status: computeResolvedStatus(false, currentSyncState.idbActive),
    };
    notifySyncListeners();
  });
}

export function getSyncStatusSnapshot(): SyncState {
  initSyncEnvironment();
  return { ...currentSyncState };
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  initSyncEnvironment();
  syncListeners.add(listener);
  listener({ ...currentSyncState });
  return () => {
    syncListeners.delete(listener);
  };
}

function markWriteStart(): void {
  initSyncEnvironment();
  activeWrites += 1;
  if (settleTimer) {
    clearTimeout(settleTimer);
    settleTimer = null;
  }
  currentSyncState = {
    ...currentSyncState,
    status: 'syncing',
  };
  notifySyncListeners();
}

function markWriteEnd(idbOk: boolean, key: OfflineStoreKey): void {
  activeWrites = Math.max(0, activeWrites - 1);
  const nowIso = new Date().toISOString();
  currentSyncState = {
    ...currentSyncState,
    idbActive: idbOk,
    lastSavedAt: nowIso,
  };

  if (idbOk && syncChannel) {
    try {
      syncChannel.postMessage({ key, updatedAt: nowIso });
    } catch {
      // Ignore broadcast errors
    }
  }

  if (activeWrites === 0) {
    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settleTimer = null;
      currentSyncState = {
        ...currentSyncState,
        status: computeResolvedStatus(
          currentSyncState.isOnline,
          currentSyncState.idbActive
        ),
      };
      notifySyncListeners();
    }, 220);
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window;
}

function openOfflineDB(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export function recordLocalWriteTimestamp(key: OfflineStoreKey): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LS_TIMESTAMPS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[key] = new Date().toISOString();
    window.localStorage.setItem(LS_TIMESTAMPS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

export function getLocalWriteTimestamp(key: OfflineStoreKey): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_TIMESTAMPS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[key] === 'string' ? map[key] : null;
  } catch {
    return null;
  }
}

export function safeLocalStorageWrite(
  lsKey: string,
  storeKey: OfflineStoreKey,
  value: unknown
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(lsKey, JSON.stringify(value));
    recordLocalWriteTimestamp(storeKey);
    return true;
  } catch {
    // If quota exceeded on large tournaments/matches, remove stale LS entry so IDB stays authoritative
    try {
      window.localStorage.removeItem(lsKey);
    } catch {
      // Ignore
    }
    return false;
  }
}

export async function idbWrite<T>(key: OfflineStoreKey, data: T): Promise<void> {
  markWriteStart();
  const db = await openOfflineDB();
  if (!db) {
    markWriteEnd(false, key);
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredRecord<T> = {
        key,
        updatedAt: new Date().toISOString(),
        data,
      };
      store.put(record);
      tx.oncomplete = () => {
        markWriteEnd(true, key);
        resolve();
      };
      tx.onerror = () => {
        markWriteEnd(false, key);
        resolve();
      };
    } catch {
      markWriteEnd(false, key);
      resolve();
    }
  });
}

export async function idbRead<T>(key: OfflineStoreKey): Promise<StoredRecord<T> | null> {
  const db = await openOfflineDB();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as StoredRecord<T> | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getStorageUsageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
} | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== 'function'
  ) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    if (typeof est.usage === 'number' && typeof est.quota === 'number') {
      return { usageBytes: est.usage, quotaBytes: est.quota };
    }
  } catch {
    // Ignore estimate failure
  }
  return null;
}

export function loadAICacheSync(): AICacheState {
  try {
    const raw = window.localStorage.getItem(AI_CACHE_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AICacheState;
      if (parsed && parsed.commentaryByMatch && parsed.editorialByMatch) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage error
  }
  return { commentaryByMatch: {}, editorialByMatch: {} };
}

export function persistAICache(cache: AICacheState): void {
  safeLocalStorageWrite(AI_CACHE_LS_KEY, 'ai_cache', cache);
  void idbWrite('ai_cache', cache);
}

export interface FullWorkspaceBackup {
  app: 'OverLog' | 'Sahir Associates';
  version: 4 | 5;
  exportedAt: string;
  matchHistory: MatchHistoryState;
  recentMatches?: SavedMatchRecord[];
  savedTeams: Team[];
  tournaments: TournamentsStoreState;
  activeTournamentContext: { tournamentId: string; fixtureId: string } | null;
  aiCache: AICacheState;
  brandSettings?: BrandSettings;
  appSettings?: AppScoringSettings;
}

export function downloadWorkspaceBackup(backup: FullWorkspaceBackup): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sahir_cricket_offline_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export interface SavedMatchRecord {
  matchId: string;
  config: MatchConfig;
  events: DeliveryEvent[];
  updatedAt: string;
}

const RECENT_MATCHES_LS_KEY = 'overlog_recent_matches_v2';

export function loadRecentMatchesSync(): SavedMatchRecord[] {
  try {
    const raw = window.localStorage.getItem(RECENT_MATCHES_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedMatchRecord[];
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (r) =>
          r &&
          typeof r.matchId === 'string' &&
          r.config &&
          Array.isArray(r.events)
      );
    }
  } catch {
    // Ignore parse/storage error
  }
  return [];
}

export function persistRecentMatches(records: SavedMatchRecord[]): void {
  safeLocalStorageWrite(RECENT_MATCHES_LS_KEY, 'recent_matches', records);
  void idbWrite('recent_matches', records);
}

export function upsertRecentMatchRecord(
  existing: SavedMatchRecord[],
  snapshot: MatchSnapshot
): SavedMatchRecord[] {
  if (
    snapshot.events.length === 0 &&
    snapshot.config.matchId === 'match_initial'
  ) {
    return existing;
  }
  const nextRecord: SavedMatchRecord = {
    matchId: snapshot.config.matchId,
    config: snapshot.config,
    events: snapshot.events,
    updatedAt:
      snapshot.events[snapshot.events.length - 1]?.timestamp ??
      new Date().toISOString(),
  };
  const filtered = existing.filter((r) => r.matchId !== nextRecord.matchId);
  return [nextRecord, ...filtered].slice(0, 40);
}
