import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  HardDrive,
  Image as ImageIcon,
  MoreVertical,
  Palette,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Settings,
  Trash2,
  Trophy,
  Tv,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { computeMatchState } from '../engine/cricketEngine';
import {
  TOURNAMENT_FORMAT_META,
  TournamentsStoreState,
} from '../engine/tournament';
import {
  ComputedMatchState,
  DeliveryEvent,
  MatchConfig,
  Team,
} from '../engine/types';
import { BrandSettings } from '../services/brandSettings';
import {
  downloadMatchSummaryPdf,
  downloadMatchSummaryPng,
  exportMatchScorecardCsv,
  exportMatchScorecardJson,
} from '../services/exportService';
import {
  AICacheState,
  SavedMatchRecord,
  SyncState,
} from '../services/offlineStorage';
import { DeleteMatchTarget } from './DeleteMatchConfirmModal';
import { PWAInstallButton } from './PWAInstallButton';
import { SahirEmblem, SahirLogo } from './SahirBrand';

export type DashboardHubTab = 'overview' | 'matches' | 'tournaments' | 'teams';

export interface UnifiedDashboardMatch {
  matchId: string;
  config: MatchConfig;
  events: DeliveryEvent[];
  computed: ComputedMatchState;
  updatedAt: string;
  isLive: boolean;
  isCurrentlyLoaded: boolean;
  source: 'standalone' | 'tournament';
  tournamentId?: string;
  tournamentName?: string;
  fixtureId?: string;
  fixtureLabel?: string;
}

interface HomeDashboardViewProps {
  currentConfig: MatchConfig;
  currentEvents: DeliveryEvent[];
  recentMatches: SavedMatchRecord[];
  tournamentsStore: TournamentsStoreState;
  savedTeams: Team[];
  activeTournamentContext: { tournamentId: string; fixtureId: string } | null;
  aiCache: AICacheState;
  brandSettings: BrandSettings;
  syncState: SyncState;
  onStartQuickMatch: () => void;
  onDuplicateMatchSettings: (config: MatchConfig) => void;
  onResumeMatch: (item: UnifiedDashboardMatch) => void;
  onOpenScorecard: (item: UnifiedDashboardMatch) => void;
  onRequestDeleteMatch: (target: DeleteMatchTarget) => void;
  onOpenTournament: (tournamentId: string) => void;
  onCreateTournament: () => void;
  onEditTeam: (team: Team) => void;
  onCreateTeam: () => void;
  onOpenTournamentsView: () => void;
  onOpenConsoleView: () => void;
  onOpenEngineLab?: () => void;
  onOpenSettings: () => void;
  onOpenBrandSettings: () => void;
  onOpenBackup: () => void;
  onOpenBroadcastSync?: () => void;
}

function formatUpdatedLabel(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function getFormatBadgeText(config: MatchConfig): string {
  if (config.format === 'CUSTOM') {
    return `${config.totalOvers} Ov`;
  }
  return config.format;
}

function getDefaultRoleNames(team: Team): {
  captainName: string | null;
  wkName: string | null;
} {
  const cap =
    team.players.find((p) => p.id === team.captainId || p.isCaptain) ?? null;
  const wk =
    team.players.find(
      (p) =>
        p.id === team.wicketkeeperId ||
        p.isWicketkeeper ||
        (!team.wicketkeeperId && p.role === 'keeper')
    ) ?? null;
  return {
    captainName: cap?.shortName ?? cap?.name ?? null,
    wkName: wk?.shortName ?? wk?.name ?? null,
  };
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  currentConfig,
  currentEvents,
  recentMatches,
  tournamentsStore,
  savedTeams,
  activeTournamentContext,
  aiCache,
  brandSettings,
  syncState,
  onStartQuickMatch,
  onDuplicateMatchSettings,
  onResumeMatch,
  onOpenScorecard,
  onRequestDeleteMatch,
  onOpenTournament,
  onCreateTournament,
  onEditTeam,
  onCreateTeam,
  onOpenTournamentsView,
  onOpenConsoleView,
  onOpenEngineLab,
  onOpenSettings,
  onOpenBrandSettings,
  onOpenBackup,
  onOpenBroadcastSync,
}) => {
  const [hubTab, setHubTab] = useState<DashboardHubTab>('overview');
  const [openMenuMatchId, setOpenMenuMatchId] = useState<string | null>(null);
  const [mobileHubMenuOpen, setMobileHubMenuOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const tournamentsSectionRef = useRef<HTMLElement | null>(null);
  const teamsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openMenuMatchId) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-match-overflow-menu="true"]')) {
        return;
      }
      setOpenMenuMatchId(null);
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [openMenuMatchId]);

  const showToast = (msg: string) => {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(null), 2600);
  };

  // Build unified Live & Recent Match lists from standalone archive + live current match + tournament fixtures
  const { liveMatches, completedMatches } = useMemo(() => {
    const tournamentFixtureIds = new Set<string>();
    const allUnified: UnifiedDashboardMatch[] = [];

    // 1. Collect tournament fixtures that have started or finished
    tournamentsStore.tournaments.forEach((trn) => {
      trn.fixtures.forEach((fix) => {
        tournamentFixtureIds.add(fix.id);
        if (!fix.teamAId || !fix.teamBId) return;
        const isCurrent =
          activeTournamentContext?.fixtureId === fix.id &&
          currentConfig.matchId === fix.id;
        const cfg = isCurrent ? currentConfig : fix.config;
        const evs = isCurrent ? currentEvents : fix.events;
        const hasActivity =
          evs.length > 0 ||
          fix.status === 'live' ||
          fix.status === 'completed' ||
          fix.status === 'no_result';
        if (!cfg || !hasActivity) return;

        const computed = computeMatchState(cfg, evs);
        const isLive =
          computed.status !== 'completed' &&
          computed.status !== 'no_result' &&
          fix.status !== 'completed' &&
          fix.status !== 'no_result';
        const updatedAt =
          evs[evs.length - 1]?.timestamp ?? trn.createdAt;

        allUnified.push({
          matchId: fix.id,
          config: cfg,
          events: evs,
          computed,
          updatedAt,
          isLive,
          isCurrentlyLoaded: isCurrent,
          source: 'tournament',
          tournamentId: trn.id,
          tournamentName: trn.name,
          fixtureId: fix.id,
          fixtureLabel: `#${fix.matchNumber} · ${fix.label}`,
        });
      });
    });

    // 2. Collect standalone matches (recent archive + current active match if not already covered)
    const seenStandaloneIds = new Set<string>();
    const standaloneSources: Array<{
      matchId: string;
      config: MatchConfig;
      events: DeliveryEvent[];
      updatedAt: string;
      isCurrentlyLoaded: boolean;
    }> = [];

    const currentIsTournament =
      Boolean(activeTournamentContext) &&
      tournamentFixtureIds.has(currentConfig.matchId);
    const currentIsReal =
      !currentIsTournament &&
      (currentEvents.length > 0 || currentConfig.matchId !== 'match_initial');

    if (currentIsReal) {
      seenStandaloneIds.add(currentConfig.matchId);
      standaloneSources.push({
        matchId: currentConfig.matchId,
        config: currentConfig,
        events: currentEvents,
        updatedAt:
          currentEvents[currentEvents.length - 1]?.timestamp ??
          new Date().toISOString(),
        isCurrentlyLoaded: true,
      });
    }

    recentMatches.forEach((rec) => {
      if (
        tournamentFixtureIds.has(rec.matchId) ||
        seenStandaloneIds.has(rec.matchId)
      ) {
        return;
      }
      seenStandaloneIds.add(rec.matchId);
      standaloneSources.push({
        matchId: rec.matchId,
        config: rec.config,
        events: rec.events,
        updatedAt: rec.updatedAt,
        isCurrentlyLoaded: rec.matchId === currentConfig.matchId,
      });
    });

    standaloneSources.forEach((src) => {
      const computed = computeMatchState(src.config, src.events);
      const isLive =
        computed.status !== 'completed' && computed.status !== 'no_result';
      allUnified.push({
        matchId: src.matchId,
        config: src.config,
        events: src.events,
        computed,
        updatedAt: src.updatedAt,
        isLive,
        isCurrentlyLoaded: src.isCurrentlyLoaded,
        source: 'standalone',
      });
    });

    const sortByRecent = (a: UnifiedDashboardMatch, b: UnifiedDashboardMatch) => {
      if (a.isCurrentlyLoaded && !b.isCurrentlyLoaded) return -1;
      if (!a.isCurrentlyLoaded && b.isCurrentlyLoaded) return 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    };

    const live = allUnified.filter((m) => m.isLive).sort(sortByRecent);
    const completed = allUnified
      .filter((m) => !m.isLive)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return { liveMatches: live, completedMatches: completed };
  }, [
    activeTournamentContext,
    currentConfig,
    currentEvents,
    recentMatches,
    tournamentsStore.tournaments,
  ]);

  const handleExportPng = async (item: UnifiedDashboardMatch) => {
    setOpenMenuMatchId(null);
    try {
      const res = await downloadMatchSummaryPng(
        item.computed,
        aiCache.editorialByMatch[item.matchId] ?? null,
        false,
        brandSettings
      );
      showToast(
        res === 'shared'
          ? 'Match summary card shared.'
          : 'Match summary PNG downloaded.'
      );
    } catch {
      showToast('Unable to export PNG summary.');
    }
  };

  const handleExportPdf = async (item: UnifiedDashboardMatch) => {
    setOpenMenuMatchId(null);
    try {
      await downloadMatchSummaryPdf(
        item.computed,
        aiCache.editorialByMatch[item.matchId] ?? null,
        brandSettings
      );
      showToast('Match scorecard PDF downloaded.');
    } catch {
      showToast('Unable to export PDF scorecard.');
    }
  };

  const handleExportCsv = (item: UnifiedDashboardMatch) => {
    setOpenMenuMatchId(null);
    exportMatchScorecardCsv(item.computed, item.events, brandSettings);
    showToast('Match scorecard CSV downloaded.');
  };

  const handleExportJson = (item: UnifiedDashboardMatch) => {
    setOpenMenuMatchId(null);
    exportMatchScorecardJson(
      item.computed,
      item.events,
      aiCache.editorialByMatch[item.matchId] ?? null,
      brandSettings
    );
    showToast('Match scorecard JSON downloaded.');
  };

  const buildDeleteTarget = (item: UnifiedDashboardMatch): DeleteMatchTarget => {
    const inn1 = item.computed.inningsMap[1];
    const inn2 = item.computed.inningsMap[2];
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
      item.computed.status === 'no_result'
        ? 'NO RESULT'
        : item.isLive
          ? 'LIVE'
          : 'COMPLETED';

    let tournamentContext: DeleteMatchTarget['tournamentContext'];
    if (
      item.source === 'tournament' &&
      item.tournamentId &&
      item.fixtureId
    ) {
      const trn = tournamentsStore.tournaments.find(
        (t) => t.id === item.tournamentId
      );
      const fix = trn?.fixtures.find((f) => f.id === item.fixtureId);
      const isKnockout = fix
        ? fix.stage !== 'league' &&
          fix.stage !== 'group_a' &&
          fix.stage !== 'group_b'
        : false;
      const isCustom = Boolean(fix?.isCustom);
      tournamentContext = {
        tournamentId: item.tournamentId,
        tournamentName: item.tournamentName || trn?.name || 'Tournament',
        fixtureId: item.fixtureId,
        fixtureLabel: item.fixtureLabel || fix?.label || 'Match',
        isKnockout,
        isCustom,
        willRemoveFixture: isCustom,
      };
    }

    return {
      matchId: item.matchId,
      title: item.config.title,
      subtitle:
        item.source === 'tournament'
          ? `${item.tournamentName ?? 'Tournament'} · ${item.fixtureLabel ?? ''}`
          : `${getFormatBadgeText(item.config)} · ${item.config.venue || 'Standalone Match'}`,
      teamA: {
        name: item.config.teamA.name,
        shortCode: item.config.teamA.shortCode,
        color: item.config.teamA.color,
        score: getTeamScore(item.config.teamA.id),
      },
      teamB: {
        name: item.config.teamB.name,
        shortCode: item.config.teamB.shortCode,
        color: item.config.teamB.color,
        score: getTeamScore(item.config.teamB.id),
      },
      statusLabel,
      resultText: item.computed.resultText,
      ballCount: item.events.length,
      source: item.source,
      tournamentContext,
    };
  };

  const syncLabel =
    syncState.status === 'syncing'
      ? 'Saving…'
      : !syncState.isOnline
        ? 'Offline Ready · Saved on Device'
        : 'Online · Synced';

  const compactSyncLabel =
    syncState.status === 'syncing'
      ? 'Saving'
      : !syncState.isOnline
        ? 'Offline · Saved'
        : 'Online · Synced';

  const showMatchesHub = hubTab === 'overview' || hubTab === 'matches';
  const showTournamentsHub = hubTab === 'overview' || hubTab === 'tournaments';
  const showTeamsHub = hubTab === 'overview' || hubTab === 'teams';

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F4F6F9] text-[#1E293B] pb-24 md:pb-10 overflow-x-clip">
      {/* Dedicated Top Header Bar (#184285) */}
      <header className="sticky top-0 z-30 bg-[#184285] text-white border-b border-[#12336B] shadow-sm pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1440px] mx-auto h-14 px-3 sm:px-6 flex items-center justify-between sm:grid sm:grid-cols-[1fr_auto_1fr] gap-2">
          {/* Left: Sahir Associates Brand Lockup */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 sm:justify-self-start">
            <span className="sm:hidden inline-flex items-center gap-1.5 bg-white border border-[#E2E8F0] rounded-lg px-2 py-1 shadow-xs shrink-0">
              <SahirEmblem className="w-5 h-5" />
              <span className="font-display text-[11px] font-extrabold tracking-wide text-[#3B5563] hidden min-[400px]:inline">
                SAHIR
              </span>
            </span>
            <h1 className="sm:hidden font-display text-[13px] font-bold tracking-tight text-white truncate">
              Match Hub
            </h1>
            <span className="hidden sm:inline-flex shrink-0">
              <SahirLogo
                organizationName={brandSettings.organizationName}
                size="sm"
                pillSurface
              />
            </span>
          </div>

          {/* Center: Dashboard Title (Desktop & Tablet) */}
          <div className="hidden sm:block text-center justify-self-center px-1">
            <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap">
              Match &amp; Tournament Hub
            </h1>
          </div>

          {/* Right: Quick Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 sm:justify-self-end">
            <button
              type="button"
              onClick={onOpenBackup}
              title={syncLabel}
              aria-label={`Storage: ${syncLabel}. Open Backup`}
              className={`min-h-[36px] px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                syncState.status === 'syncing'
                  ? 'bg-amber-400/20 border-amber-300/50 text-amber-100'
                  : !syncState.isOnline
                    ? 'bg-emerald-500/20 border-emerald-300/45 text-emerald-100 hover:bg-emerald-500/30'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              {syncState.status === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : !syncState.isOnline ? (
                <WifiOff className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              ) : syncState.idbActive ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
              ) : (
                <HardDrive className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span className="hidden md:inline 2xl:hidden">{compactSyncLabel}</span>
              <span className="hidden 2xl:inline">{syncLabel}</span>
            </button>

            <span className="hidden sm:inline-flex">
              <PWAInstallButton variant="header" />
            </span>

            <button
              type="button"
              onClick={onOpenTournamentsView}
              title="Open Tournaments"
              className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
              <span className="hidden lg:inline">Tournaments</span>
            </button>

            {onOpenBroadcastSync && (
              <button
                type="button"
                onClick={onOpenBroadcastSync}
                title="OBS Studio Broadcast Overlay & Live Sync"
                aria-label="Open OBS Broadcast Sync"
                className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
                <span className="hidden xl:inline">OBS Sync</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenBrandSettings}
              title="Brand & Scorecard Theme"
              aria-label="Open Brand Settings"
              className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
              <span className="hidden xl:inline">Brand</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              title="Match Settings & Scoring Preferences"
              aria-label="Open Settings"
              className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
              <span className="hidden xl:inline">Settings</span>
            </button>

            <button
              type="button"
              onClick={onStartQuickMatch}
              className="min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg bg-[#0095D9] hover:bg-[#0284C7] text-white border border-[#38BDF8]/50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Quick Match</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileHubMenuOpen(true)}
              aria-label="More hub tools and settings"
              title="More tools & settings"
              className="md:hidden min-h-[36px] min-w-[36px] px-2 py-1.5 rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Overflow Sheet */}
      {mobileHubMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Hub tools and settings"
          onClick={() => setMobileHubMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#F4F6F9] border border-[#E2E8F0] shadow-2xl max-h-[88dvh] flex flex-col min-h-0 overflow-hidden"
          >
            <div className="shrink-0 px-4 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Hub Tools &amp; Settings
                </h3>
                <p className="text-[11px] text-[#9BD2E9]">
                  {brandSettings.organizationName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileHubMenuOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white/85 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-2.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileHubMenuOpen(false);
                    onOpenTournamentsView();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                >
                  <Trophy className="w-4 h-4 text-[#0095D9] shrink-0" />
                  <span>Tournaments Hub</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileHubMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#184285] shrink-0" />
                  <span>Match Settings &amp; Scoring Rules</span>
                </button>

                {onOpenBroadcastSync && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileHubMenuOpen(false);
                      onOpenBroadcastSync();
                    }}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                  >
                    <Tv className="w-4 h-4 text-[#0095D9] shrink-0" />
                    <span>OBS Broadcast Sync</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMobileHubMenuOpen(false);
                    onOpenBrandSettings();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                >
                  <Palette className="w-4 h-4 text-[#0095D9] shrink-0" />
                  <span>Brand &amp; Export Theme</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileHubMenuOpen(false);
                    onOpenBackup();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                >
                  <HardDrive className="w-4 h-4 text-[#184285] shrink-0" />
                  <span>Offline Backup &amp; Restore</span>
                </button>

                {onOpenEngineLab && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileHubMenuOpen(false);
                      onOpenEngineLab();
                    }}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                  >
                    <FlaskConical className="w-4 h-4 text-[#0095D9] shrink-0" />
                    <span>Engine Lab (Rule Tests &amp; Harness)</span>
                  </button>
                )}
              </div>

              <PWAInstallButton variant="card" />
            </div>
          </div>
        </div>
      )}

      {/* Compact Top Action Strip + Hub Switcher */}
      <div className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Instant One-Tap Quick Actions */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={onStartQuickMatch}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              Quick Match
            </button>

            <button
              type="button"
              onClick={() => {
                setHubTab('tournaments');
                tournamentsSectionRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'nearest',
                });
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-[#ECEFF3] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 text-[#0095D9] shrink-0" />
              <span>Tournaments</span>
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#184285] bg-[#ECEFF3] px-1.5 py-0.5 rounded">
                {tournamentsStore.tournaments.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHubTab('teams');
                teamsSectionRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'nearest',
                });
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-[#ECEFF3] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Users className="w-3.5 h-3.5 text-[#184285] shrink-0" />
              <span>Saved Teams</span>
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#184285] bg-[#ECEFF3] px-1.5 py-0.5 rounded">
                {savedTeams.length}
              </span>
            </button>

            {liveMatches.length > 0 && (
              <button
                type="button"
                onClick={onOpenConsoleView}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#0095D9]/35 text-[#184285] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Radio className="w-3.5 h-3.5 text-[#0095D9] shrink-0" />
                Live Console
              </button>
            )}
          </div>

          {/* Hub Filter Segmented Strip */}
          <div
            role="tablist"
            aria-label="Dashboard sections"
            className="inline-flex items-center p-1 bg-[#ECEFF3] rounded-xl border border-[#E2E8F0] max-w-full overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'matches', label: 'Matches' },
                { id: 'tournaments', label: 'Tournaments' },
                { id: 'teams', label: 'Teams' },
              ] as const
            ).map((t) => {
              const active = hubTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setHubTab(t.id)}
                  className={`min-h-[30px] px-3 py-1 text-xs font-bold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#184285] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#184285]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {exportNotice && (
        <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3">
          <div className="px-4 py-2.5 bg-white border border-[#0095D9]/40 rounded-xl shadow-xs text-xs font-semibold text-[#184285] flex items-center justify-between gap-2">
            <span className="min-w-0">{exportNotice}</span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="text-[#64748B] hover:text-[#1E293B] text-xs font-bold cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Dashboard Grid */}
      <div
        className={`max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-5 grid gap-5 ${
          hubTab === 'overview' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
        }`}
      >
        {/* Left / Primary Column: Live Matches & Recent Scorecards */}
        {showMatchesHub && (
          <div
            className={`flex flex-col gap-5 min-w-0 ${
              hubTab === 'overview' ? 'lg:col-span-7' : ''
            }`}
          >
            {/* LIVE MATCHES SECTION */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-visible shadow-xs">
              <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] rounded-t-2xl flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="w-3.5 h-3.5 text-[#0095D9]" />
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Live Matches
                  </h2>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono tabular-nums text-[10px] font-bold text-[#184285]">
                    {liveMatches.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onStartQuickMatch}
                  className="text-[11px] font-bold text-[#184285] hover:text-[#0095D9] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Match
                </button>
              </div>

              {liveMatches.length === 0 ? (
                <div className="px-4 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#1E293B]">
                      No live matches in progress
                    </div>
                    <div className="text-xs text-[#64748B] mt-0.5">
                      Configure teams, rules, and opening players in under 30 seconds.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onStartQuickMatch}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start Quick Match
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {liveMatches.map((item) => {
                    const activeInn =
                      item.computed.inningsMap[
                        item.computed.activeInningsNumber
                      ] ?? item.computed.inningsMap[1];
                    const inn1 = item.computed.inningsMap[1];
                    const inn2 = item.computed.inningsMap[2];

                    const teamARow = (() => {
                      if (inn1?.battingTeam.id === item.config.teamA.id) {
                        return inn1;
                      }
                      if (inn2?.battingTeam.id === item.config.teamA.id) {
                        return inn2;
                      }
                      return undefined;
                    })();
                    const teamBRow = (() => {
                      if (inn1?.battingTeam.id === item.config.teamB.id) {
                        return inn1;
                      }
                      if (inn2?.battingTeam.id === item.config.teamB.id) {
                        return inn2;
                      }
                      return undefined;
                    })();

                    const isSecondInningsChase =
                      item.computed.activeInningsNumber === 2 &&
                      inn2 &&
                      inn2.target !== null &&
                      inn2.runsNeeded !== null &&
                      inn2.runsNeeded > 0;
                    const liveMenuKey = `live_${item.matchId}`;
                    const liveMenuOpen = openMenuMatchId === liveMenuKey;

                    return (
                      <div
                        key={item.matchId}
                        className="relative p-4 hover:bg-[#F8FAFC] transition-colors flex items-start justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onResumeMatch(item)}
                          className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095D9] rounded-lg"
                        >
                          {/* Meta & LIVE badge row */}
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#0095D9]/40 text-[10px] font-extrabold tracking-wider text-[#184285]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0095D9]" />
                                LIVE
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] font-mono text-[10px] font-bold text-[#475569]">
                                {getFormatBadgeText(item.config)}
                              </span>
                              <span className="text-xs font-semibold text-[#475569] truncate">
                                {item.source === 'tournament' &&
                                item.tournamentName
                                  ? `${item.tournamentName} · ${item.fixtureLabel}`
                                  : item.config.venue || 'Standalone Match'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {activeInn && (
                                <span className="font-mono tabular-nums text-[11px] font-bold text-[#184285] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded">
                                  CRR {activeInn.currentRunRate.toFixed(2)}
                                </span>
                              )}
                              {activeInn?.requiredRunRate !== null &&
                                activeInn?.requiredRunRate !== undefined && (
                                  <span className="font-mono tabular-nums text-[11px] font-bold text-[#0095D9] bg-[#EFF6FF] border border-[#0095D9]/30 px-2 py-0.5 rounded">
                                    RRR {activeInn.requiredRunRate.toFixed(2)}
                                  </span>
                                )}
                            </div>
                          </div>

                          {/* Team A & Team B Score Rows */}
                          <div className="flex flex-col gap-2">
                            {(
                              [
                                {
                                  team: item.config.teamA,
                                  inn: teamARow,
                                },
                                {
                                  team: item.config.teamB,
                                  inn: teamBRow,
                                },
                              ] as const
                            ).map(({ team, inn }) => {
                              const isBattingNow =
                                activeInn?.battingTeam.id === team.id;
                              return (
                                <div
                                  key={team.id}
                                  className="flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-[11px] font-extrabold text-white shrink-0"
                                      style={{
                                        backgroundColor: team.color || '#184285',
                                      }}
                                    >
                                      {team.shortCode}
                                    </span>
                                    <span
                                      className={`text-sm truncate ${
                                        isBattingNow
                                          ? 'font-bold text-[#184285]'
                                          : 'font-semibold text-[#1E293B]'
                                      }`}
                                    >
                                      {team.name}
                                    </span>
                                    {isBattingNow && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#0095D9]/15 text-[#184285] text-[10px] font-bold whitespace-nowrap">
                                        Batting
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-baseline gap-2 shrink-0">
                                    {inn ? (
                                      <>
                                        <span className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-[#1E293B]">
                                          {inn.runs}/{inn.wickets}
                                        </span>
                                        <span className="font-mono tabular-nums text-xs text-[#64748B]">
                                          ({inn.oversDisplay} /{' '}
                                          {inn.totalOversAllowed}.0)
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-xs font-medium text-[#64748B]">
                                        Yet to bat
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Chase Strip & Resume Prompt */}
                          <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-[#184285]">
                              {isSecondInningsChase && inn2 ? (
                                <span className="font-mono tabular-nums">
                                  Need {inn2.runsNeeded} runs off{' '}
                                  {inn2.remainingBalls} balls
                                  {inn2.requiredRunRate !== null
                                    ? ` · RRR ${inn2.requiredRunRate.toFixed(2)}`
                                    : ''}
                                </span>
                              ) : (
                                <span>{item.computed.resultText}</span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0095D9] whitespace-nowrap">
                              Open Console
                              <ChevronRight className="w-4 h-4" />
                            </span>
                          </div>
                        </button>

                        {/* Overflow Menu Trigger for Live Match */}
                        <div className="relative shrink-0" data-match-overflow-menu="true">
                          <button
                            type="button"
                            aria-label={`More options for ${item.config.title}`}
                            aria-expanded={liveMenuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuMatchId(liveMenuOpen ? null : liveMenuKey);
                            }}
                            className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#ECEFF3] flex items-center justify-center text-[#475569] cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {liveMenuOpen && (
                            <div className="absolute right-0 top-10 z-40 w-56 max-w-[calc(100vw-2rem)] bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuMatchId(null);
                                  onResumeMatch(item);
                                }}
                                className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5 text-[#0095D9]" />
                                Resume Scoring Console
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuMatchId(null);
                                  onOpenScorecard(item);
                                }}
                                className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <ClipboardList className="w-3.5 h-3.5 text-[#184285]" />
                                Open Full Scorecard
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuMatchId(null);
                                  onDuplicateMatchSettings(item.config);
                                }}
                                className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5 text-[#0095D9]" />
                                Duplicate Match Settings
                              </button>
                              <div className="my-1 border-t border-[#E2E8F0]" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuMatchId(null);
                                  onRequestDeleteMatch(buildDeleteTarget(item));
                                }}
                                className="w-full px-3.5 py-2 text-left font-semibold text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Match
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* RECENT MATCHES / SCORECARDS SECTION */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-visible shadow-xs">
              <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] rounded-t-2xl flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-3.5 h-3.5 text-[#184285]" />
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Recent Matches
                  </h2>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono tabular-nums text-[10px] font-bold text-[#184285]">
                    {completedMatches.length}
                  </span>
                </div>
                <span className="text-[11px] text-[#64748B] font-medium">
                  Tap match for full scorecard
                </span>
              </div>

              {completedMatches.length === 0 ? (
                <div className="px-4 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#1E293B]">
                      No completed match scorecards yet
                    </div>
                    <div className="text-xs text-[#64748B] mt-0.5">
                      Finished quick matches and tournament fixtures will appear here for export and review.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {completedMatches.map((item) => {
                    const inn1 = item.computed.inningsMap[1];
                    const inn2 = item.computed.inningsMap[2];

                    const getTeamInnings = (teamId: string) => {
                      if (inn1?.battingTeam.id === teamId) return inn1;
                      if (inn2?.battingTeam.id === teamId) return inn2;
                      return undefined;
                    };

                    const innA = getTeamInnings(item.config.teamA.id);
                    const innB = getTeamInnings(item.config.teamB.id);
                    const menuOpen = openMenuMatchId === item.matchId;

                    return (
                      <div
                        key={item.matchId}
                        className="relative p-4 hover:bg-[#F8FAFC] transition-colors flex items-start justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenScorecard(item)}
                          className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none"
                        >
                          {/* Format, Tournament tag, Date */}
                          <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="px-2 py-0.5 rounded bg-[#ECEFF3] border border-[#E2E8F0] font-mono text-[10px] font-bold text-[#184285]">
                              {getFormatBadgeText(item.config)}
                            </span>
                            {item.source === 'tournament' &&
                              item.tournamentName && (
                                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#0095D9]/30 text-[10px] font-bold text-[#184285] truncate max-w-[200px]">
                                  {item.tournamentName}
                                </span>
                              )}
                            {item.updatedAt && (
                              <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                                {formatUpdatedLabel(item.updatedAt)}
                              </span>
                            )}
                            {item.config.venue && (
                              <span className="text-[11px] text-[#64748B] truncate max-w-[160px]">
                                · {item.config.venue}
                              </span>
                            )}
                          </div>

                          {/* Both Teams & Final Scores */}
                          <div className="flex flex-col gap-1.5">
                            {(
                              [
                                { team: item.config.teamA, inn: innA },
                                { team: item.config.teamB, inn: innB },
                              ] as const
                            ).map(({ team, inn }) => {
                              const isWinner =
                                item.computed.winnerTeamId === team.id;
                              return (
                                <div
                                  key={team.id}
                                  className="flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="w-7 h-7 rounded-lg flex items-center justify-center font-mono text-[10px] font-extrabold text-white shrink-0"
                                      style={{
                                        backgroundColor:
                                          team.color || '#184285',
                                      }}
                                    >
                                      {team.shortCode}
                                    </span>
                                    <span
                                      className={`text-sm truncate ${
                                        isWinner
                                          ? 'font-bold text-[#1E293B]'
                                          : 'font-medium text-[#475569]'
                                      }`}
                                    >
                                      {team.name}
                                    </span>
                                  </div>

                                  <div className="font-mono tabular-nums text-sm shrink-0">
                                    {inn ? (
                                      <>
                                        <span
                                          className={
                                            isWinner
                                              ? 'font-extrabold text-[#1E293B]'
                                              : 'font-semibold text-[#475569]'
                                          }
                                        >
                                          {inn.runs}/{inn.wickets}
                                        </span>
                                        <span className="text-xs text-[#64748B] ml-1.5">
                                          ({inn.oversDisplay})
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-xs text-[#94A3B8]">
                                        —
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Result Summary */}
                          <div className="mt-2.5 text-xs font-bold text-[#184285]">
                            {item.computed.resultText}
                          </div>
                        </button>

                        {/* Overflow Menu Trigger */}
                        <div className="relative shrink-0" data-match-overflow-menu="true">
                          <button
                            type="button"
                            aria-label={`More options for ${item.config.title}`}
                            aria-expanded={menuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuMatchId(
                                menuOpen ? null : item.matchId
                              );
                            }}
                            className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#ECEFF3] flex items-center justify-center text-[#475569] cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div className="absolute right-0 top-10 z-40 w-56 max-w-[calc(100vw-2rem)] bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuMatchId(null);
                                  onOpenScorecard(item);
                                }}
                                className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <ClipboardList className="w-3.5 h-3.5 text-[#184285]" />
                                Open Full Scorecard
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuMatchId(null);
                                  onDuplicateMatchSettings(item.config);
                                }}
                                className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5 text-[#0095D9]" />
                                Duplicate Match Settings
                              </button>
                              <div className="my-1 border-t border-[#E2E8F0]" />
                              <button
                                type="button"
                                onClick={() => void handleExportPng(item)}
                                className="w-full px-3.5 py-2 text-left font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-[#184285]" />
                                Export Summary PNG
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleExportPdf(item)}
                                className="w-full px-3.5 py-2 text-left font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5 text-[#184285]" />
                                Export Scorecard PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportCsv(item)}
                                className="w-full px-3.5 py-2 text-left font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                                Export CSV
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportJson(item)}
                                className="w-full px-3.5 py-2 text-left font-medium text-[#475569] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 text-[#64748B]" />
                                Export JSON
                              </button>
                              <div className="my-1 border-t border-[#E2E8F0]" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuMatchId(null);
                                  onRequestDeleteMatch(buildDeleteTarget(item));
                                }}
                                className="w-full px-3.5 py-2 text-left font-semibold text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Match
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Right / Secondary Column: Tournaments Hub & Saved Teams Hub */}
        {(showTournamentsHub || showTeamsHub) && (
          <div
            className={`flex flex-col gap-5 min-w-0 ${
              hubTab === 'overview' ? 'lg:col-span-5' : ''
            }`}
          >
            {/* TOURNAMENTS HUB */}
            {showTournamentsHub && (
              <section
                ref={tournamentsSectionRef}
                className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs"
              >
                <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-3.5 h-3.5 text-[#184285]" />
                    <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                      Tournaments
                    </h2>
                    <span className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono tabular-nums text-[10px] font-bold text-[#184285]">
                      {tournamentsStore.tournaments.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onCreateTournament}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#184285] hover:bg-[#256BB2] text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Tournament
                  </button>
                </div>

                {tournamentsStore.tournaments.length === 0 ? (
                  <div className="px-4 py-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        No tournaments created yet
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        Auto-generate Round-Robin, Group + Knockouts, or Playoffs with live NRR standings.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onCreateTournament}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0095D9] hover:bg-[#0284C7] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Tournament
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {tournamentsStore.tournaments.map((trn) => {
                      const totalFix = trn.fixtures.length;
                      const playedFix = trn.fixtures.filter(
                        (f) =>
                          f.status === 'completed' || f.status === 'no_result'
                      ).length;
                      const pct =
                        totalFix > 0
                          ? Math.round((playedFix / totalFix) * 100)
                          : 0;
                      const isActive =
                        trn.id === tournamentsStore.activeTournamentId;

                      return (
                        <button
                          key={trn.id}
                          type="button"
                          onClick={() => onOpenTournament(trn.id)}
                          className="w-full px-4 py-3.5 hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#1E293B] truncate">
                                {trn.name}
                              </span>
                              {isActive && (
                                <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#0095D9]/35 text-[10px] font-bold text-[#184285]">
                                  Active
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                              <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] font-semibold text-[#184285]">
                                {TOURNAMENT_FORMAT_META[trn.format].label}
                              </span>
                              <span className="font-mono tabular-nums">
                                {trn.teams.length} Teams
                              </span>
                              <span>·</span>
                              <span className="font-mono tabular-nums font-semibold text-[#1E293B]">
                                {playedFix} / {totalFix} Matches Played
                              </span>
                            </div>

                            {/* Compact Progress Bar */}
                            <div className="mt-2 h-1.5 w-full bg-[#ECEFF3] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#184285] to-[#0095D9] rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* SAVED TEAMS HUB */}
            {showTeamsHub && (
              <section
                ref={teamsSectionRef}
                className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs"
              >
                <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-[#184285]" />
                    <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                      Saved Teams
                    </h2>
                    <span className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono tabular-nums text-[10px] font-bold text-[#184285]">
                      {savedTeams.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onCreateTeam}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#184285] hover:bg-[#256BB2] text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Team
                  </button>
                </div>

                {savedTeams.length === 0 ? (
                  <div className="px-4 py-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        No saved teams yet
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        Build reusable club squads with default Captain (C) &amp; Keeper (WK) roles.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onCreateTeam}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Team
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {savedTeams.map((team) => {
                      const { captainName, wkName } = getDefaultRoleNames(team);
                      return (
                        <button
                          key={team.id}
                          type="button"
                          onClick={() => onEditTeam(team)}
                          className="w-full px-4 py-3 hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-extrabold text-white shrink-0"
                              style={{
                                backgroundColor: team.color || '#184285',
                              }}
                            >
                              {team.shortCode}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-[#1E293B] truncate">
                                  {team.name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] font-mono tabular-nums text-[10px] font-bold text-[#475569]">
                                  {team.players.length} Players
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#64748B]">
                                {captainName && (
                                  <span>
                                    <strong className="text-[#184285]">
                                      C:
                                    </strong>{' '}
                                    {captainName}
                                  </span>
                                )}
                                {wkName && (
                                  <span>
                                    <strong className="text-[#0095D9]">
                                      WK:
                                    </strong>{' '}
                                    {wkName}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 text-xs font-semibold text-[#184285] shrink-0">
                            <span className="hidden sm:inline">Edit</span>
                            <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Quick Local Storage Utility Strip on Overview */}
            {hubTab === 'overview' && (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Database className="w-4 h-4 text-[#0095D9] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1E293B] truncate">
                      Offline-First Local Workspace
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      All matches, squads, and tournaments persist in IndexedDB.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenBackup}
                  className="min-h-[34px] px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] text-xs font-bold text-[#184285] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Backup / Restore
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
