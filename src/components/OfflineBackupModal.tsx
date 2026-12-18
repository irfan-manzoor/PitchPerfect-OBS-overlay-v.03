import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  ShieldCheck,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { MatchHistoryState } from '../engine/store';
import { TournamentsStoreState } from '../engine/tournament';
import { Team } from '../engine/types';
import { AppScoringSettings } from '../services/appSettings';
import { BrandSettings } from '../services/brandSettings';
import {
  AICacheState,
  downloadWorkspaceBackup,
  FullWorkspaceBackup,
  getStorageUsageEstimate,
  isIndexedDBAvailable,
  SyncState,
} from '../services/offlineStorage';
import { PWAInstallButton } from './PWAInstallButton';

interface OfflineBackupModalProps {
  matchHistory: MatchHistoryState;
  recentMatchesCount?: number;
  savedTeams: Team[];
  tournaments: TournamentsStoreState;
  activeTournamentContext: { tournamentId: string; fixtureId: string } | null;
  aiCache: AICacheState;
  brandSettings: BrandSettings;
  appSettings: AppScoringSettings;
  syncState: SyncState;
  recentMatches?: import('../services/offlineStorage').SavedMatchRecord[];
  onRestoreBackup: (backup: FullWorkspaceBackup) => void;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const OfflineBackupModal: React.FC<OfflineBackupModalProps> = ({
  matchHistory,
  recentMatches = [],
  savedTeams,
  tournaments,
  activeTournamentContext,
  aiCache,
  brandSettings,
  appSettings,
  syncState,
  onRestoreBackup,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [storageEstimate, setStorageEstimate] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void getStorageUsageEstimate().then((est) => {
      if (active && est) setStorageEstimate(est);
    });
    return () => {
      active = false;
    };
  }, []);

  const idbSupported = isIndexedDBAvailable();
  const isOnline = syncState.isOnline;

  const totalTournamentEvents = tournaments.tournaments.reduce(
    (sum, t) => sum + t.fixtures.reduce((fs, f) => fs + f.events.length, 0),
    0
  );

  const handleDownloadBackup = () => {
    downloadWorkspaceBackup({
      app: 'Sahir Associates',
      version: 5,
      exportedAt: new Date().toISOString(),
      matchHistory,
      recentMatches,
      savedTeams,
      tournaments,
      activeTournamentContext,
      aiCache,
      brandSettings,
      appSettings,
    });
    setMessage('Offline workspace backup downloaded as JSON.');
    setError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullWorkspaceBackup;
      if (
        !parsed ||
        (parsed.app !== 'OverLog' && parsed.app !== 'Sahir Associates') ||
        !parsed.matchHistory?.present ||
        !Array.isArray(parsed.tournaments?.tournaments)
      ) {
        throw new Error('Invalid Sahir Associates backup file.');
      }
      onRestoreBackup(parsed);
      setMessage('Workspace restored cleanly to IndexedDB & device storage.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse backup file.');
      setMessage(null);
    }
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Backup and Restore Offline Data"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[88dvh] min-h-0">
        <div className="px-5 py-4 bg-[#184285] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#9BD2E9]" />
            <h2 className="font-display text-base font-bold">
              Backup &amp; Restore Data (JSON)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Backup Modal"
            className="p-1.5 text-white/80 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4 text-xs overflow-y-auto modal-scroll">
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Primary Local Database</span>
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {idbSupported ? 'IndexedDB Active' : 'LocalStorage Fallback'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Offline App Shell (PWA)</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#184285]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0095D9] shrink-0" />
                {syncState.swReady ? 'Offline Ready · Cached' : 'Caching Assets…'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Connection Status</span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#1E293B]">
                {isOnline ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Online · Synced
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Offline Ready · Saved on Device
                  </>
                )}
              </span>
            </div>
            {storageEstimate && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]">
                <span className="text-[#64748B] inline-flex items-center gap-1">
                  <HardDrive className="w-3 h-3" />
                  Device Storage Used
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#475569]">
                  {formatBytes(storageEstimate.usageBytes)} / {formatBytes(storageEstimate.quotaBytes)}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
              <div className="text-[11px] text-[#64748B]">Saved Teams</div>
              <div className="font-mono tabular-nums text-base font-bold text-[#1E293B] mt-0.5">
                {savedTeams.length}
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
              <div className="text-[11px] text-[#64748B]">Tournaments</div>
              <div className="font-mono tabular-nums text-base font-bold text-[#1E293B] mt-0.5">
                {tournaments.tournaments.length}
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
              <div className="text-[11px] text-[#64748B]">Recent Matches</div>
              <div className="font-mono tabular-nums text-base font-bold text-[#0095D9] mt-0.5">
                {recentMatches.length}
              </div>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
              <div className="text-[11px] text-[#64748B]">Total Balls</div>
              <div className="font-mono tabular-nums text-base font-bold text-amber-600 mt-0.5">
                {matchHistory.present.events.length + totalTournamentEvents}
              </div>
            </div>
          </div>

          <p className="text-[#64748B] leading-relaxed">
            Every ball, wicket, edit, team roster, tournament fixture, and Sahir Associates brand setting auto-saves immediately to IndexedDB. Export a single JSON archive to back up or transfer matches between phones without internet.
          </p>

          {message && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 font-medium">
              {message}
            </div>
          )}
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="flex-1 min-h-[42px] px-4 py-2 bg-[#184285] hover:bg-[#256BB2] text-white font-bold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Backup (.json)
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 min-h-[42px] px-4 py-2 bg-[#F8FAFC] hover:bg-[#ECEFF3] border border-[#CBD5E1] text-[#1E293B] font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Restore Backup (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <PWAInstallButton variant="card" />
        </div>
      </div>
    </div>
  );
};
