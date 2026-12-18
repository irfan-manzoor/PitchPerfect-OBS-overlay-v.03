import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CloudOff,
  Coins,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  MoreVertical,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { computeMatchState } from '../engine/cricketEngine';
import { FORMAT_TEMPLATES, suggestMaxOversPerBowler } from '../engine/formats';
import { loadSavedTeams, saveTeamsLibrary } from '../engine/seed';
import {
  computePointsTable,
  computeTournamentLeaderboards,
  createMatchConfigForTeams,
  createTournament,
  FixtureStage,
  PointsTableRow,
  resolveTournamentBrackets,
  simulateTournamentFixture,
  Tournament,
  TOURNAMENT_FORMAT_META,
  TournamentFixture,
  TournamentFormat,
  TournamentsStoreState,
} from '../engine/tournament';
import { MatchConfig, MatchFormat, Player, Team } from '../engine/types';
import { BrandSettings } from '../services/brandSettings';
import {
  downloadMatchSummaryPdf,
  downloadMatchSummaryPng,
  exportMatchScorecardCsv,
  exportMatchScorecardJson,
  exportTournamentCsv,
  exportTournamentJson,
} from '../services/exportService';
import { AICacheState, PostMatchEditorial } from '../services/offlineStorage';
import { DeleteMatchTarget } from './DeleteMatchConfirmModal';
import { MatchAnalyticsCharts } from './MatchAnalyticsCharts';
import { PostMatchEditorialCard } from './PostMatchEditorialCard';
import { SahirEmblem, SahirLogo } from './SahirBrand';

interface TournamentViewProps {
  store: TournamentsStoreState;
  activeScoringFixtureId: string | null;
  aiCache: AICacheState;
  brandSettings: BrandSettings;
  onSaveEditorial: (editorial: PostMatchEditorial) => void;
  onOpenBackup: () => void;
  onUpdateStore: (next: TournamentsStoreState) => void;
  externalOpenCreateKey?: number;
  onBackToHome: () => void;
  onLaunchFixtureToConsole: (params: {
    tournamentId: string;
    fixtureId: string;
    config: MatchConfig;
    events: TournamentFixture['events'];
    strikerId: string | null;
    nonStrikerId: string | null;
    bowlerId: string | null;
  }) => void;
  onOpenCompletedFixtureScorecard: (params: {
    tournamentId: string;
    fixtureId: string;
    config: MatchConfig;
    events: TournamentFixture['events'];
  }) => void;
  onRequestDeleteMatch: (target: DeleteMatchTarget) => void;
}

type TournamentTab = 'fixtures' | 'standings' | 'leaderboards';
type LeaderboardSubTab = 'runs' | 'wickets' | 'economy' | 'sixes' | 'mvp';

function makeQuickTeam(name: string, shortCode: string, color: string): Team {
  const id = `team_${shortCode.toLowerCase()}_${Date.now().toString(36)}`;
  const roles: Player['role'][] = [
    'batter',
    'batter',
    'batter',
    'all_rounder',
    'keeper',
    'all_rounder',
    'all_rounder',
    'bowler',
    'bowler',
    'bowler',
    'bowler',
  ];
  const players: Player[] = roles.map((role, idx) => ({
    id: `${id}_p${idx + 1}`,
    name: `${shortCode} Player ${idx + 1}`,
    shortName: `${shortCode[0]}. Player ${idx + 1}`,
    role,
    battingStyle: idx % 3 === 1 ? 'LHB' : 'RHB',
    bowlingStyle:
      role === 'bowler' || role === 'all_rounder' ? 'RFM' : undefined,
    isCaptain: idx === 0,
    isWicketkeeper: idx === 4,
  }));
  return {
    id,
    name,
    shortCode: shortCode.toUpperCase().slice(0, 4),
    color,
    captainId: players[0].id,
    wicketkeeperId: players[4].id,
    players,
    substitutes: [],
  };
}

function isKnockoutStage(stage: FixtureStage): boolean {
  return stage !== 'league' && stage !== 'group_a' && stage !== 'group_b';
}

function getFixtureStatusLabel(status: TournamentFixture['status']): string {
  switch (status) {
    case 'live':
      return 'LIVE';
    case 'completed':
      return 'COMPLETED';
    case 'no_result':
      return 'NO RESULT';
    default:
      return 'UPCOMING';
  }
}

export const TournamentView: React.FC<TournamentViewProps> = ({
  store,
  activeScoringFixtureId,
  aiCache,
  brandSettings,
  onSaveEditorial,
  onOpenBackup,
  onUpdateStore,
  externalOpenCreateKey,
  onBackToHome,
  onLaunchFixtureToConsole,
  onOpenCompletedFixtureScorecard,
  onRequestDeleteMatch,
}) => {
  const [tab, setTab] = useState<TournamentTab>('fixtures');
  const [lbTab, setLbTab] = useState<LeaderboardSubTab>('runs');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAddMatchModal, setShowAddMatchModal] = useState(false);
  const [openMenuFixtureId, setOpenMenuFixtureId] = useState<string | null>(null);
  const [overrideFixture, setOverrideFixture] =
    useState<TournamentFixture | null>(null);
  const [inspectFixture, setInspectFixture] =
    useState<TournamentFixture | null>(null);
  const [tossFixture, setTossFixture] = useState<TournamentFixture | null>(
    null
  );

  useEffect(() => {
    if (!openMenuFixtureId) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-fixture-overflow-menu="true"]')) {
        return;
      }
      setOpenMenuFixtureId(null);
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [openMenuFixtureId]);

  useEffect(() => {
    if (externalOpenCreateKey && externalOpenCreateKey > 0) {
      setSavedTeams(loadSavedTeams());
      setShowCreateModal(true);
    }
  }, [externalOpenCreateKey]);

  // Toss modal state
  const [tossWinnerId, setTossWinnerId] = useState<string>('');
  const [tossDecision, setTossDecision] = useState<'bat' | 'bowl'>('bat');
  const [strikerId, setStrikerId] = useState<string>('');
  const [nonStrikerId, setNonStrikerId] = useState<string>('');
  const [bowlerId, setBowlerId] = useState<string>('');

  // Add Match (+ Match) modal state
  const [addMatchTeamAId, setAddMatchTeamAId] = useState<string>('');
  const [addMatchTeamBId, setAddMatchTeamBId] = useState<string>('');
  const [addMatchStage, setAddMatchStage] = useState<FixtureStage>('league');
  const [addMatchLabel, setAddMatchLabel] = useState<string>('');
  const [addMatchVenue, setAddMatchVenue] = useState<string>('Main Ground');

  // Knockout Manual Override state
  const [overrideTeamAId, setOverrideTeamAId] = useState<string>('');
  const [overrideTeamBId, setOverrideTeamBId] = useState<string>('');

  // Create tournament wizard state
  const [savedTeams, setSavedTeams] = useState<Team[]>(() => loadSavedTeams());
  const [newName, setNewName] = useState('');
  const [newFormat, setNewFormat] = useState<TournamentFormat>('ipl_playoffs');
  const [newMatchFormat, setNewMatchFormat] = useState<MatchFormat>('T20');
  const [newOvers, setNewOvers] = useState<number>(20);
  const [newMaxBowler, setNewMaxBowler] = useState<number>(4);
  const [newDoubleRR, setNewDoubleRR] = useState<boolean>(false);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>(() =>
    loadSavedTeams()
      .slice(0, 4)
      .map((t) => t.id)
  );
  const [quickTeamName, setQuickTeamName] = useState('');
  const [quickTeamCode, setQuickTeamCode] = useState('');

  const activeTournament = useMemo(
    () =>
      store.tournaments.find((t) => t.id === store.activeTournamentId) ??
      store.tournaments[0],
    [store]
  );

  const updateActiveTournament = (nextTrn: Tournament) => {
    onUpdateStore({
      ...store,
      tournaments: store.tournaments.map((t) =>
        t.id === nextTrn.id ? nextTrn : t
      ),
    });
  };

  const overallTable = useMemo(
    () => (activeTournament ? computePointsTable(activeTournament, 'ALL') : []),
    [activeTournament]
  );

  const groupATable = useMemo(
    () =>
      activeTournament && activeTournament.format === 'group_knockout'
        ? computePointsTable(activeTournament, 'A')
        : [],
    [activeTournament]
  );

  const groupBTable = useMemo(
    () =>
      activeTournament && activeTournament.format === 'group_knockout'
        ? computePointsTable(activeTournament, 'B')
        : [],
    [activeTournament]
  );

  const potmByMatch = useMemo(() => {
    const map: Record<string, { playerName: string; teamShortCode: string }> =
      {};
    Object.entries(aiCache.editorialByMatch).forEach(([matchId, ed]) => {
      if (ed?.playerOfTheMatch) {
        map[matchId] = {
          playerName: ed.playerOfTheMatch.playerName,
          teamShortCode: ed.playerOfTheMatch.teamShortCode,
        };
      }
    });
    return map;
  }, [aiCache.editorialByMatch]);

  const leaderboards = useMemo(
    () =>
      activeTournament
        ? computeTournamentLeaderboards(activeTournament, potmByMatch)
        : {
            mostRuns: [],
            mostWickets: [],
            bestEconomy: [],
            mostSixes: [],
            mvp: [],
          },
    [activeTournament, potmByMatch]
  );

  const completedFixturesCount = activeTournament
    ? activeTournament.fixtures.filter(
        (f) => f.status === 'completed' || f.status === 'no_result'
      ).length
    : 0;

  const leaderRow = overallTable[0];
  const mvpLeader = leaderboards.mvp[0];

  const handleOpenFixtureRow = (fix: TournamentFixture) => {
    if (!activeTournament) return;

    // Completed or No-Result fixtures with recorded match config -> open full Scorecard view
    if (
      (fix.status === 'completed' || fix.status === 'no_result') &&
      fix.config
    ) {
      onOpenCompletedFixtureScorecard({
        tournamentId: activeTournament.id,
        fixtureId: fix.id,
        config: fix.config,
        events: fix.events,
      });
      return;
    }

    if (!fix.teamAId || !fix.teamBId) {
      if (isKnockoutStage(fix.stage)) {
        openOverrideModal(fix);
      }
      return;
    }

    const teamA = activeTournament.teams.find((t) => t.id === fix.teamAId);
    const teamB = activeTournament.teams.find((t) => t.id === fix.teamBId);
    if (!teamA || !teamB) return;

    // Live fixture (or already has deliveries) -> resume Scoring Console directly
    if (fix.events.length > 0 && fix.config) {
      onLaunchFixtureToConsole({
        tournamentId: activeTournament.id,
        fixtureId: fix.id,
        config: fix.config,
        events: fix.events,
        strikerId: null,
        nonStrikerId: null,
        bowlerId: null,
      });
      return;
    }

    // Upcoming scheduled fixture -> open Toss & Openers prompt pre-loaded with saved squads & tournament format
    setTossFixture(fix);
    setTossWinnerId(teamA.id);
    setTossDecision('bat');
    setStrikerId(teamA.players[0]?.id ?? '');
    setNonStrikerId(teamA.players[1]?.id ?? '');
    const defaultBowler =
      [...teamB.players]
        .reverse()
        .find((p) => p.role === 'bowler' || p.role === 'all_rounder')?.id ??
      teamB.players[teamB.players.length - 1]?.id ??
      '';
    setBowlerId(defaultBowler);
  };

  const handleConfirmTossLaunch = () => {
    if (
      !activeTournament ||
      !tossFixture ||
      !tossFixture.teamAId ||
      !tossFixture.teamBId
    ) {
      return;
    }
    const teamA = activeTournament.teams.find(
      (t) => t.id === tossFixture.teamAId
    );
    const teamB = activeTournament.teams.find(
      (t) => t.id === tossFixture.teamBId
    );
    if (!teamA || !teamB) return;

    const cfg = createMatchConfigForTeams(
      tossFixture.id,
      `${activeTournament.name} · ${tossFixture.label}: ${teamA.shortCode} vs ${teamB.shortCode}`,
      tossFixture.venue ?? tossFixture.config?.venue ?? 'Main Ground',
      activeTournament.matchFormat,
      activeTournament.totalOvers,
      activeTournament.maxOversPerBowler,
      teamA,
      teamB,
      tossWinnerId,
      tossDecision
    );

    const batTeam = cfg.battingFirstTeamId === teamA.id ? teamA : teamB;
    const bowlTeam = cfg.battingFirstTeamId === teamA.id ? teamB : teamA;

    const validStriker = batTeam.players.some((p) => p.id === strikerId)
      ? strikerId
      : batTeam.players[0]?.id ?? null;
    const validNonStriker = batTeam.players.some(
      (p) => p.id === nonStrikerId && p.id !== validStriker
    )
      ? nonStrikerId
      : batTeam.players.find((p) => p.id !== validStriker)?.id ?? null;
    const validBowler = bowlTeam.players.some((p) => p.id === bowlerId)
      ? bowlerId
      : bowlTeam.players[bowlTeam.players.length - 1]?.id ?? null;

    const nextTrn = resolveTournamentBrackets({
      ...activeTournament,
      fixtures: activeTournament.fixtures.map((f) =>
        f.id === tossFixture.id ? { ...f, config: cfg } : f
      ),
    });
    updateActiveTournament(nextTrn);
    setTossFixture(null);

    onLaunchFixtureToConsole({
      tournamentId: activeTournament.id,
      fixtureId: tossFixture.id,
      config: cfg,
      events: tossFixture.events,
      strikerId: validStriker,
      nonStrikerId: validNonStriker,
      bowlerId: validBowler,
    });
  };

  const handleSimulateFixture = (fix: TournamentFixture) => {
    if (!activeTournament) return;
    const next = simulateTournamentFixture(activeTournament, fix.id);
    updateActiveTournament(next);
  };

  const handleMarkNoResult = (fix: TournamentFixture) => {
    if (!activeTournament) return;
    const next = resolveTournamentBrackets({
      ...activeTournament,
      fixtures: activeTournament.fixtures.map((f) =>
        f.id === fix.id ? { ...f, status: 'no_result' as const } : f
      ),
    });
    updateActiveTournament(next);
  };

  const openAddMatchModal = () => {
    if (!activeTournament) {
      setSavedTeams(loadSavedTeams());
      setShowCreateModal(true);
      return;
    }
    const tA = activeTournament.teams[0]?.id ?? '';
    const tB = activeTournament.teams[1]?.id ?? '';
    setAddMatchTeamAId(tA);
    setAddMatchTeamBId(tB);
    setAddMatchStage(
      activeTournament.format === 'group_knockout' ? 'group_a' : 'league'
    );
    setAddMatchLabel(`Match ${activeTournament.fixtures.length + 1}`);
    setAddMatchVenue('Main Ground');
    setShowAddMatchModal(true);
  };

  const handleConfirmAddMatch = () => {
    if (!activeTournament || !addMatchTeamAId || !addMatchTeamBId) return;
    if (addMatchTeamAId === addMatchTeamBId) return;
    const tA = activeTournament.teams.find((t) => t.id === addMatchTeamAId);
    const tB = activeTournament.teams.find((t) => t.id === addMatchTeamBId);
    if (!tA || !tB) return;

    const nextNum =
      activeTournament.fixtures.reduce(
        (max, f) => Math.max(max, f.matchNumber),
        0
      ) + 1;
    const id = `${activeTournament.id}_m${String(nextNum).padStart(2, '0')}_${Date.now().toString(36).slice(-3)}`;
    const label = addMatchLabel.trim() || `Match ${nextNum}`;
    const venue = addMatchVenue.trim() || 'Main Ground';

    const config = createMatchConfigForTeams(
      id,
      `${activeTournament.name} · ${label}: ${tA.shortCode} vs ${tB.shortCode}`,
      venue,
      activeTournament.matchFormat,
      activeTournament.totalOvers,
      activeTournament.maxOversPerBowler,
      tA,
      tB
    );

    const group: 'A' | 'B' | undefined =
      addMatchStage === 'group_a'
        ? 'A'
        : addMatchStage === 'group_b'
          ? 'B'
          : undefined;

    const newFix: TournamentFixture = {
      id,
      matchNumber: nextNum,
      stage: addMatchStage,
      group,
      label,
      teamAId: tA.id,
      teamBId: tB.id,
      venue,
      manualTeamsOverride: isKnockoutStage(addMatchStage),
      isCustom: true,
      status: 'scheduled',
      config,
      events: [],
      winnerTeamId: null,
      loserTeamId: null,
      isTied: false,
      resultText: `${tA.shortCode} vs ${tB.shortCode} · Scheduled`,
    };

    const updated = resolveTournamentBrackets({
      ...activeTournament,
      fixtures: [...activeTournament.fixtures, newFix],
    });
    updateActiveTournament(updated);
    setShowAddMatchModal(false);
    setTab('fixtures');
  };

  const openOverrideModal = (fix: TournamentFixture) => {
    if (!activeTournament) return;
    setOverrideFixture(fix);
    setOverrideTeamAId(fix.teamAId ?? activeTournament.teams[0]?.id ?? '');
    setOverrideTeamBId(fix.teamBId ?? activeTournament.teams[1]?.id ?? '');
  };

  const handleSaveKnockoutOverride = () => {
    if (!activeTournament || !overrideFixture) return;
    if (!overrideTeamAId || !overrideTeamBId || overrideTeamAId === overrideTeamBId)
      return;
    const tA = activeTournament.teams.find((t) => t.id === overrideTeamAId);
    const tB = activeTournament.teams.find((t) => t.id === overrideTeamBId);
    if (!tA || !tB) return;

    const config = createMatchConfigForTeams(
      overrideFixture.id,
      `${activeTournament.name} · ${overrideFixture.label}: ${tA.shortCode} vs ${tB.shortCode}`,
      overrideFixture.venue ?? overrideFixture.config?.venue ?? 'Main Ground',
      activeTournament.matchFormat,
      activeTournament.totalOvers,
      activeTournament.maxOversPerBowler,
      tA,
      tB
    );

    const updated = resolveTournamentBrackets({
      ...activeTournament,
      fixtures: activeTournament.fixtures.map((f) =>
        f.id === overrideFixture.id
          ? {
              ...f,
              teamAId: tA.id,
              teamBId: tB.id,
              config,
              manualTeamsOverride: true,
              resultText: `${tA.shortCode} vs ${tB.shortCode} · Manual Seed`,
            }
          : f
      ),
    });
    updateActiveTournament(updated);
    setOverrideFixture(null);
  };

  const handleResetKnockoutOverride = () => {
    if (!activeTournament || !overrideFixture) return;
    const updated = resolveTournamentBrackets({
      ...activeTournament,
      fixtures: activeTournament.fixtures.map((f) =>
        f.id === overrideFixture.id
          ? {
              ...f,
              teamAId: null,
              teamBId: null,
              config: null,
              manualTeamsOverride: false,
            }
          : f
      ),
    });
    updateActiveTournament(updated);
    setOverrideFixture(null);
  };

  const handleAddQuickTeam = () => {
    const trimmed = quickTeamName.trim();
    const code = quickTeamCode.trim().toUpperCase().slice(0, 4);
    if (!trimmed || code.length < 2) return;
    const palette = [
      '#0095D9',
      '#256BB2',
      '#10B981',
      '#F59E0B',
      '#9BD2E9',
      '#184285',
    ];
    const created = makeQuickTeam(
      trimmed,
      code,
      palette[savedTeams.length % palette.length]
    );
    const nextSaved = [...savedTeams, created];
    setSavedTeams(nextSaved);
    saveTeamsLibrary(nextSaved);
    setSelectedTeamIds((prev) => [...prev, created.id]);
    setQuickTeamName('');
    setQuickTeamCode('');
  };

  const handleCreateTournament = () => {
    const teams = savedTeams.filter((t) => selectedTeamIds.includes(t.id));
    const minReq = TOURNAMENT_FORMAT_META[newFormat].minTeams;
    if (teams.length < minReq) return;

    const created = createTournament({
      name: newName.trim() || 'Club Trophy',
      season: '2026',
      format: newFormat,
      matchFormat: newMatchFormat,
      totalOvers: newOvers,
      maxOversPerBowler: newMaxBowler,
      doubleRoundRobin: newDoubleRR,
      teams,
    });

    onUpdateStore({
      tournaments: [created, ...store.tournaments],
      activeTournamentId: created.id,
    });
    setShowCreateModal(false);
    setTab('fixtures');
  };

  // Grouped Fixtures Sections: LEAGUE STAGE (or GROUP A / GROUP B), SEMI-FINALS / PLAYOFFS, FINAL
  const fixtureSections = useMemo(() => {
    if (!activeTournament) return [];
    const sections: Array<{
      id: string;
      title: string;
      subtitle?: string;
      items: TournamentFixture[];
    }> = [];

    if (activeTournament.format === 'group_knockout') {
      const groupA = activeTournament.fixtures.filter(
        (f) => f.stage === 'group_a'
      );
      const groupB = activeTournament.fixtures.filter(
        (f) => f.stage === 'group_b'
      );
      const leagueExtra = activeTournament.fixtures.filter(
        (f) => f.stage === 'league'
      );
      if (groupA.length > 0) {
        sections.push({
          id: 'group_a',
          title: 'GROUP A',
          subtitle: 'Top 2 advance to Semi-Finals',
          items: groupA,
        });
      }
      if (groupB.length > 0) {
        sections.push({
          id: 'group_b',
          title: 'GROUP B',
          subtitle: 'Top 2 advance to Semi-Finals',
          items: groupB,
        });
      }
      if (leagueExtra.length > 0) {
        sections.push({
          id: 'league_stage',
          title: 'LEAGUE STAGE',
          items: leagueExtra,
        });
      }
    } else {
      const leagueItems = activeTournament.fixtures.filter(
        (f) =>
          f.stage === 'league' || f.stage === 'group_a' || f.stage === 'group_b'
      );
      if (leagueItems.length > 0) {
        sections.push({
          id: 'league_stage',
          title: 'LEAGUE STAGE',
          subtitle: `${leagueItems.filter((f) => f.status === 'completed' || f.status === 'no_result').length} of ${leagueItems.length} played`,
          items: leagueItems,
        });
      }
    }

    const semiItems = activeTournament.fixtures.filter(
      (f) =>
        f.stage === 'semi_1' ||
        f.stage === 'semi_2' ||
        f.stage === 'qualifier_1' ||
        f.stage === 'eliminator' ||
        f.stage === 'qualifier_2'
    );
    if (semiItems.length > 0) {
      sections.push({
        id: 'semi_finals',
        title:
          activeTournament.format === 'ipl_playoffs'
            ? 'PLAYOFFS (Q1 · ELIMINATOR · Q2)'
            : 'SEMI-FINALS',
        subtitle: 'Auto-populated from standings (manual override available)',
        items: semiItems,
      });
    }

    const finalItems = activeTournament.fixtures.filter(
      (f) => f.stage === 'final'
    );
    if (finalItems.length > 0) {
      sections.push({
        id: 'final',
        title: 'FINAL',
        subtitle: 'Championship Decider',
        items: finalItems,
      });
    }

    return sections;
  }, [activeTournament]);

  const renderFixtureRow = (fix: TournamentFixture) => {
    if (!activeTournament) return null;
    const teamA = fix.teamAId
      ? activeTournament.teams.find((t) => t.id === fix.teamAId)
      : null;
    const teamB = fix.teamBId
      ? activeTournament.teams.find((t) => t.id === fix.teamBId)
      : null;
    const isActiveInConsole = activeScoringFixtureId === fix.id;
    const hasTeams = Boolean(teamA && teamB);
    const isKnockout = isKnockoutStage(fix.stage);
    const venueLabel = fix.venue ?? fix.config?.venue ?? 'Main Ground';
    const menuOpen = openMenuFixtureId === fix.id;
    const willRemoveFixture =
      Boolean(fix.isCustom) ||
      (fix.status === 'scheduled' && fix.events.length === 0 && !isKnockout);
    const hasRemovableState =
      Boolean(fix.isCustom) ||
      fix.events.length > 0 ||
      fix.status !== 'scheduled' ||
      !isKnockout;

    const triggerDeleteFixture = () => {
      const statusLabel: DeleteMatchTarget['statusLabel'] =
        fix.status === 'live'
          ? 'LIVE'
          : fix.status === 'completed'
            ? 'COMPLETED'
            : fix.status === 'no_result'
              ? 'NO RESULT'
              : 'UPCOMING';

      onRequestDeleteMatch({
        matchId: fix.id,
        title:
          fix.config?.title ??
          `${activeTournament.name} · ${fix.label}`,
        subtitle: `${activeTournament.name} · Match ${fix.matchNumber} · ${fix.label}`,
        teamA: {
          name: teamA?.name ?? fix.homeSeedLabel ?? 'TBD',
          shortCode: teamA?.shortCode ?? 'TBD',
          color: teamA?.color,
          score: fix.teamASummary ?? null,
        },
        teamB: {
          name: teamB?.name ?? fix.awaySeedLabel ?? 'TBD',
          shortCode: teamB?.shortCode ?? 'TBD',
          color: teamB?.color,
          score: fix.teamBSummary ?? null,
        },
        statusLabel,
        resultText: fix.resultText,
        ballCount: fix.events.length,
        source: 'tournament',
        tournamentContext: {
          tournamentId: activeTournament.id,
          tournamentName: activeTournament.name,
          fixtureId: fix.id,
          fixtureLabel: `Match ${fix.matchNumber} · ${fix.label}`,
          isKnockout,
          isCustom: Boolean(fix.isCustom),
          willRemoveFixture,
        },
      });
    };

    return (
      <div
        key={fix.id}
        className={`relative bg-white transition-colors ${
          isActiveInConsole ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8FAFC]'
        }`}
      >
        <div className="px-4 py-3.5 flex flex-col gap-3">
          {/* Top Row: Match Number, Stage/Venue Subtitle, Status Pill & Overflow Menu */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
              <span className="font-mono tabular-nums font-bold text-[#184285]">
                Match {fix.matchNumber}
              </span>
              {fix.label !== `Match ${fix.matchNumber}` && (
                <>
                  <span className="text-[#CBD5E1]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold text-[#1E293B] truncate">
                    {fix.label}
                  </span>
                </>
              )}
              <span className="text-[#CBD5E1]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#64748B] truncate">{venueLabel}</span>
              {fix.manualTeamsOverride && (
                <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[10px] font-semibold text-[#475569]">
                  Manual Seed
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] font-extrabold uppercase tracking-wider border whitespace-nowrap ${
                  fix.status === 'live'
                    ? 'bg-[#EFF6FF] text-[#184285] border-[#0095D9]/45'
                    : fix.status === 'completed'
                      ? 'bg-[#ECFDF5] text-[#059669] border-[#10B981]/35'
                      : fix.status === 'no_result'
                        ? 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40'
                        : 'bg-[#F4F6F9] text-[#64748B] border-[#E2E8F0]'
                }`}
              >
                {getFixtureStatusLabel(fix.status)}
              </span>

              <div className="relative" data-fixture-overflow-menu="true">
                <button
                  type="button"
                  aria-label={`More actions for Match ${fix.matchNumber}`}
                  aria-expanded={menuOpen}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuFixtureId(menuOpen ? null : fix.id);
                  }}
                  className="w-8 h-8 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#ECEFF3] flex items-center justify-center text-[#475569] cursor-pointer"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 top-9 z-40 w-56 bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1.5 text-xs">
                    {hasTeams &&
                      fix.status !== 'completed' &&
                      fix.status !== 'no_result' && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuFixtureId(null);
                            handleOpenFixtureRow(fix);
                          }}
                          className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5 text-[#184285]" />
                          {fix.events.length > 0 ? 'Resume Scoring Console' : 'Toss & Score Match'}
                        </button>
                      )}

                    {fix.status === 'completed' && fix.config && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuFixtureId(null);
                          handleOpenFixtureRow(fix);
                        }}
                        className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#184285]" />
                        Open Full Scorecard
                      </button>
                    )}

                    {hasTeams && fix.status === 'scheduled' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuFixtureId(null);
                            handleSimulateFixture(fix);
                          }}
                          className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5 text-[#D97706]" />
                          Simulate Match
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuFixtureId(null);
                            handleMarkNoResult(fix);
                          }}
                          className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                        >
                          <CloudOff className="w-3.5 h-3.5 text-[#B45309]" />
                          Mark No Result
                        </button>
                      </>
                    )}

                    {isKnockout && fix.events.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuFixtureId(null);
                          openOverrideModal(fix);
                        }}
                        className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#0095D9]" />
                        {hasTeams ? 'Override Teams' : 'Assign Teams'}
                      </button>
                    )}

                    {fix.events.length > 0 && fix.config && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuFixtureId(null);
                          setInspectFixture(fix);
                        }}
                        className="w-full px-3.5 py-2 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-[#0095D9]" />
                        Charts &amp; Export
                      </button>
                    )}

                    <div className="my-1 border-t border-[#E2E8F0]" />
                    <button
                      type="button"
                      disabled={!hasRemovableState}
                      onClick={() => {
                        setOpenMenuFixtureId(null);
                        triggerDeleteFixture();
                      }}
                      className="w-full px-3.5 py-2 text-left font-semibold text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {willRemoveFixture
                          ? 'Delete Match'
                          : fix.events.length > 0 || fix.status !== 'scheduled'
                            ? 'Remove Result'
                            : 'Awaiting Qualification'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {fix.progressionWarning && (
            <div className="px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                <span className="font-medium">{fix.progressionWarning}</span>
              </div>
              {isKnockout && (
                <button
                  type="button"
                  onClick={() => openOverrideModal(fix)}
                  className="px-2.5 py-1 rounded bg-white border border-[#FCD34D] text-[11px] font-bold text-[#92400E] hover:bg-[#FEF3C7] whitespace-nowrap cursor-pointer"
                >
                  Review Teams
                </button>
              )}
            </div>
          )}

          {/* Clickable Matchup Body */}
          <button
            type="button"
            onClick={() => handleOpenFixtureRow(fix)}
            className="w-full text-left flex flex-col gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0095D9] rounded-lg"
          >
            {(
              [
                {
                  team: teamA,
                  seedLabel: fix.homeSeedLabel ?? 'TBD',
                  summary: fix.teamASummary,
                },
                {
                  team: teamB,
                  seedLabel: fix.awaySeedLabel ?? 'TBD',
                  summary: fix.teamBSummary,
                },
              ] as const
            ).map((side, sideIdx) => {
              const isWinner =
                Boolean(fix.winnerTeamId) &&
                side.team?.id === fix.winnerTeamId;
              return (
                <div
                  key={sideIdx}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center font-mono text-[11px] font-extrabold shrink-0"
                      style={{
                        backgroundColor: side.team
                          ? side.team.color || '#184285'
                          : '#ECEFF3',
                        color: side.team ? '#FFFFFF' : '#64748B',
                      }}
                    >
                      {side.team ? side.team.shortCode.slice(0, 3) : 'TBD'}
                    </span>
                    <span
                      className={`text-sm truncate ${
                        isWinner
                          ? 'font-bold text-[#184285]'
                          : side.team
                            ? 'font-semibold text-[#1E293B]'
                            : 'font-medium text-[#64748B]'
                      }`}
                    >
                      {side.team ? side.team.name : side.seedLabel}
                    </span>
                    {side.team && (
                      <span className="font-mono text-[11px] text-[#64748B] hidden sm:inline">
                        ({side.team.shortCode})
                      </span>
                    )}
                  </div>

                  <span
                    className={`font-mono tabular-nums text-sm shrink-0 ${
                      isWinner
                        ? 'font-extrabold text-[#184285]'
                        : 'font-bold text-[#1E293B]'
                    }`}
                  >
                    {side.summary ?? (side.team ? side.team.shortCode : '—')}
                  </span>
                </div>
              );
            })}

            <div className="pt-1 text-xs font-semibold text-[#184285]">
              {fix.resultText}
            </div>
          </button>

          {/* Compact Action Strip */}
          <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {hasTeams &&
                fix.status !== 'completed' &&
                fix.status !== 'no_result' && (
                  <button
                    type="button"
                    onClick={() => handleOpenFixtureRow(fix)}
                    className="min-h-[34px] px-3 py-1 bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {fix.events.length > 0 ? 'Resume Console' : 'Toss & Score'}
                  </button>
                )}

              {fix.status === 'completed' && fix.config && (
                <button
                  type="button"
                  onClick={() => handleOpenFixtureRow(fix)}
                  className="min-h-[34px] px-3 py-1 bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  Open Scorecard &amp; Log
                </button>
              )}

              {hasTeams && fix.status === 'scheduled' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSimulateFixture(fix)}
                    title="Simulate realistic ball-by-ball match log"
                    className="min-h-[34px] px-2.5 py-1 bg-[#F8FAFC] hover:bg-[#ECEFF3] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-[#D97706]" />
                    Simulate
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkNoResult(fix)}
                    title="Mark abandoned / No Result (1 pt each)"
                    className="min-h-[34px] px-2.5 py-1 bg-[#F8FAFC] hover:bg-[#FFFBEB] border border-[#E2E8F0] text-[#64748B] hover:text-[#B45309] text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <CloudOff className="w-3.5 h-3.5" />
                    NR
                  </button>
                </>
              )}

              {isKnockout && fix.events.length === 0 && (
                <button
                  type="button"
                  onClick={() => openOverrideModal(fix)}
                  className="min-h-[34px] px-2.5 py-1 bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-[#184285] text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0095D9]" />
                  {hasTeams ? 'Override Teams' : 'Assign Teams'}
                </button>
              )}
            </div>

            {fix.events.length > 0 && fix.config && (
              <button
                type="button"
                onClick={() => setInspectFixture(fix)}
                className="min-h-[34px] px-2.5 py-1 bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#0095D9]" />
                Charts &amp; Export
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderStandingsTable = (
    title: string,
    rows: PointsTableRow[],
    qualifyCount: number
  ) => (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
      <div className="px-4 py-3 bg-[#ECEFF3] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-[#475569]">
          {title}
        </h2>
        <span className="text-[11px] font-medium text-[#475569]">
          Top {qualifyCount} qualify · Pts → NRR → H2H → Wins
        </span>
      </div>
      <div className="overflow-x-auto modal-scroll">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              <th className="py-2.5 pl-4 pr-2 text-left font-bold">POS</th>
              <th className="py-2.5 px-3 text-left font-bold">TEAM</th>
              <th className="py-2.5 px-2 text-right font-bold">P</th>
              <th className="py-2.5 px-2 text-right font-bold">W</th>
              <th className="py-2.5 px-2 text-right font-bold">L</th>
              <th className="py-2.5 px-2 text-right font-bold">T</th>
              <th className="py-2.5 px-2 text-right font-bold">NR</th>
              <th className="py-2.5 px-3 text-right font-bold">PTS</th>
              <th className="py-2.5 px-3 text-right font-bold">NRR</th>
              <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                FOR
              </th>
              <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                AGAINST
              </th>
              <th className="py-2.5 pr-4 text-right font-bold whitespace-nowrap">
                FORM
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rows.map((row, idx) => {
              const isQualifying = idx < qualifyCount;
              const isCutoffRow =
                idx === qualifyCount - 1 && idx < rows.length - 1;
              const nrrFormatted =
                row.nrr > 0
                  ? `+${row.nrr.toFixed(3)}`
                  : row.nrr.toFixed(3);
              return (
                <React.Fragment key={row.team.id}>
                  <tr
                    className={`hover:bg-[#F8FAFC] transition-colors ${
                      isQualifying ? 'bg-[#EFF6FF]/35' : 'bg-white'
                    }`}
                  >
                    <td className="py-3 pl-4 pr-2 font-mono tabular-nums text-xs">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${
                          isQualifying
                            ? 'bg-[#184285] text-white'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center font-mono text-[10px] font-extrabold text-white shrink-0"
                          style={{
                            backgroundColor: row.team.color || '#184285',
                          }}
                        >
                          {row.team.shortCode.slice(0, 3)}
                        </span>
                        <span className="font-semibold text-[#1E293B]">
                          {row.team.name}
                        </span>
                        {row.allOutQuotaAdjustments > 0 && (
                          <span
                            title="All-out innings used full overs quota denominator per ICC NRR rule"
                            className="text-[10px] font-mono font-semibold text-[#D97706]"
                          >
                            *AO
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#475569]">
                      {row.played}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-[#1E293B]">
                      {row.won}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#64748B]">
                      {row.lost}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#64748B]">
                      {row.tied}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#64748B]">
                      {row.noResult}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-extrabold text-[#184285]">
                      {row.points}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${
                        row.nrr > 0
                          ? 'text-[#059669]'
                          : row.nrr < 0
                            ? 'text-[#E14B5A]'
                            : 'text-[#64748B]'
                      }`}
                    >
                      {nrrFormatted}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#475569] whitespace-nowrap">
                      {row.runsFor}/{row.oversForDisplay}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                      {row.runsAgainst}/{row.oversAgainstDisplay}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-[11px] whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {row.recentForm.length === 0 ? (
                          <span className="text-[#94A3B8]">—</span>
                        ) : (
                          row.recentForm.map((f, fIdx) => (
                            <span
                              key={fIdx}
                              className={`w-5 h-5 inline-flex items-center justify-center rounded text-[10px] font-bold ${
                                f === 'W'
                                  ? 'bg-[#ECFDF5] text-[#059669] border border-[#10B981]/30'
                                  : f === 'L'
                                    ? 'bg-[#FFF1F2] text-[#E14B5A] border border-[#E14B5A]/30'
                                    : 'bg-[#FFFBEB] text-[#D97706] border border-[#F59E0B]/30'
                              }`}
                            >
                              {f}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                  {isCutoffRow && (
                    <tr>
                      <td
                        colSpan={12}
                        className="p-0 bg-[#EFF6FF] border-y-2 border-[#0095D9]"
                      >
                        <div className="px-4 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#184285]">
                          <span>Qualification Cutoff (Top {qualifyCount})</span>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
        <span>
          NRR = (Runs Scored / Overs Faced) − (Runs Conceded / Overs Bowled) · No Result excluded
        </span>
        <span>
          *AO: All-out innings use full {activeTournament?.totalOvers}.0-over quota
        </span>
      </div>
    </div>
  );

  const inspectComputed =
    inspectFixture && inspectFixture.config
      ? computeMatchState(inspectFixture.config, inspectFixture.events)
      : null;

  const tossTeamA =
    activeTournament && tossFixture?.teamAId
      ? activeTournament.teams.find((t) => t.id === tossFixture.teamAId)
      : null;
  const tossTeamB =
    activeTournament && tossFixture?.teamBId
      ? activeTournament.teams.find((t) => t.id === tossFixture.teamBId)
      : null;
  const tossBatFirstTeam =
    tossTeamA && tossTeamB
      ? tossDecision === 'bat'
        ? tossWinnerId === tossTeamA.id
          ? tossTeamA
          : tossTeamB
        : tossWinnerId === tossTeamA.id
          ? tossTeamB
          : tossTeamA
      : null;
  const tossBowlFirstTeam =
    tossTeamA && tossTeamB && tossBatFirstTeam
      ? tossBatFirstTeam.id === tossTeamA.id
        ? tossTeamB
        : tossTeamA
      : null;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F4F6F9] text-[#1E293B] pb-24 md:pb-12 overflow-x-clip">
      {/* Tournament Top Header Bar (#184285): Back | [Tournament Name] + Sahir Lockup | + Match / Settings */}
      <header className="sticky top-0 z-30 bg-[#184285] text-white border-b border-[#12336B] shadow-sm pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1440px] mx-auto h-14 px-2.5 sm:px-6 grid grid-cols-[auto_1fr_auto] items-center gap-2">
          {/* Left: Back button */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[380px]:inline">Back</span>
            </button>
          </div>

          {/* Center: Sahir Associates Emblem/Lockup + Tournament Name */}
          <div className="flex items-center justify-center gap-2 min-w-0 px-1">
            <span className="hidden md:inline-flex shrink-0">
              <SahirLogo
                organizationName={brandSettings.organizationName}
                size="sm"
                pillSurface
              />
            </span>
            <span className="md:hidden inline-flex items-center justify-center bg-white border border-[#E2E8F0] rounded-lg p-1 shadow-xs shrink-0">
              <SahirEmblem className="w-4 h-4" />
            </span>
            <span className="font-display text-xs sm:text-base font-bold text-white truncate max-w-[140px] sm:max-w-[320px]">
              {activeTournament ? activeTournament.name : 'Tournament Hub'}
            </span>
          </div>

          {/* Right: + Match & Settings */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={openAddMatchModal}
              className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0095D9] hover:bg-[#0284C7] text-white border border-[#38BDF8]/50 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{activeTournament ? 'Match' : 'New'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              aria-label="Tournament Settings & Exports"
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Clean White Underline Tab Bar (Fixtures | Points Table | Leaderboards) */}
      {activeTournament && (
        <div className="bg-white border-b border-[#E2E8F0]">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Tournament Hub Sections"
              className="flex items-center gap-5 sm:gap-8 overflow-x-auto no-scrollbar max-w-full"
            >
              {(
                [
                  { id: 'fixtures', label: 'Fixtures' },
                  { id: 'standings', label: 'Points Table' },
                  { id: 'leaderboards', label: 'Leaderboards' },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`relative py-3.5 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'font-bold text-[#184285]'
                        : 'font-semibold text-[#64748B] hover:text-[#184285]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#184285] to-[#0095D9] rounded-t-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {store.tournaments.length > 1 && (
              <div className="flex w-full sm:w-auto pb-2 sm:py-1.5 items-center gap-2">
                <select
                  aria-label="Switch active tournament"
                  value={activeTournament.id}
                  onChange={(e) =>
                    onUpdateStore({
                      ...store,
                      activeTournamentId: e.target.value,
                    })
                  }
                  className="h-9 sm:h-8 w-full sm:w-auto px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-xs font-semibold text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                >
                  {store.tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.season})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-5 flex flex-col gap-5">
        {!activeTournament ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 flex flex-col items-center text-center gap-4 max-w-2xl mx-auto my-4 shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#F4F6F9] border border-[#E2E8F0] flex items-center justify-center">
              <SahirEmblem className="w-8 h-8 opacity-90" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1E293B]">
                No Tournaments Created
              </h2>
              <p className="text-sm text-[#475569] mt-1.5 max-w-lg leading-relaxed">
                Create a Round-Robin League, Group Stage + Knockouts, or IPL-Style Playoffs tournament to auto-generate fixtures, track Net Run Rate (NRR), and compile MVP leaderboards.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSavedTeams(loadSavedTeams());
                  setShowCreateModal(true);
                }}
                className="min-h-[44px] px-5 py-2.5 bg-[#184285] hover:bg-[#256BB2] text-white text-sm font-bold rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Tournament
              </button>
              <button
                type="button"
                onClick={onOpenBackup}
                className="min-h-[44px] px-4 py-2.5 bg-[#F8FAFC] hover:bg-[#ECEFF3] border border-[#E2E8F0] text-[#1E293B] text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Database className="w-4 h-4 text-[#0095D9]" />
                Import Backup
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Compact Summary Strip */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl px-4 py-3 grid grid-cols-2 lg:grid-cols-4 gap-3 shadow-xs">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Format
                </div>
                <div className="text-sm font-bold text-[#1E293B] mt-0.5">
                  {TOURNAMENT_FORMAT_META[activeTournament.format].shortLabel} ·{' '}
                  {activeTournament.totalOvers} Ov ({activeTournament.teams.length} Teams)
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Matches Played
                </div>
                <div className="text-sm font-mono tabular-nums font-bold text-[#1E293B] mt-0.5">
                  {completedFixturesCount} / {activeTournament.fixtures.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Table Leader
                </div>
                <div className="text-sm font-mono tabular-nums font-bold text-[#184285] mt-0.5">
                  {leaderRow && leaderRow.played > 0
                    ? `${leaderRow.team.shortCode} · ${leaderRow.points} pts (${leaderRow.nrr >= 0 ? '+' : ''}${leaderRow.nrr.toFixed(3)})`
                    : 'Awaiting result'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  MVP Leader
                </div>
                <div className="text-sm font-mono tabular-nums font-bold text-[#0095D9] mt-0.5">
                  {mvpLeader
                    ? `${mvpLeader.shortName} · ${mvpLeader.totalPoints} pts`
                    : 'No stats yet'}
                </div>
              </div>
            </div>

            {/* TAB 1: FIXTURES & KNOCKOUT BRACKET */}
            {tab === 'fixtures' && (
              <div className="flex flex-col gap-5">
                {fixtureSections.map((sec) => (
                  <section
                    key={sec.id}
                    className="bg-white border border-[#E2E8F0] rounded-2xl overflow-visible shadow-xs"
                  >
                    <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] rounded-t-2xl flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                          {sec.title}
                        </h2>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono tabular-nums text-[10px] font-bold text-[#184285]">
                          {sec.items.length}
                        </span>
                      </div>
                      {sec.subtitle && (
                        <span className="text-[11px] font-medium text-[#64748B]">
                          {sec.subtitle}
                        </span>
                      )}
                    </div>
                    <div className="divide-y divide-[#E2E8F0]">
                      {sec.items.map(renderFixtureRow)}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* TAB 2: POINTS TABLE & NRR */}
            {tab === 'standings' && (
              <div className="flex flex-col gap-5">
                {activeTournament.format === 'group_knockout' ? (
                  <>
                    {renderStandingsTable('GROUP A', groupATable, 2)}
                    {renderStandingsTable('GROUP B', groupBTable, 2)}
                  </>
                ) : (
                  renderStandingsTable(
                    'POINTS TABLE',
                    overallTable,
                    TOURNAMENT_FORMAT_META[activeTournament.format]
                      .qualifierCount
                  )
                )}
              </div>
            )}

            {/* TAB 3: LEADERBOARDS */}
            {tab === 'leaderboards' && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {(
                    [
                      { id: 'runs', label: 'Batting (Most Runs)' },
                      { id: 'wickets', label: 'Bowling (Most Wickets)' },
                      { id: 'economy', label: 'Best Economy' },
                      { id: 'sixes', label: 'Most Sixes' },
                      { id: 'mvp', label: 'Tournament MVP' },
                    ] as const
                  ).map((sub) => {
                    const active = lbTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setLbTab(sub.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-full border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#184285] text-white border-[#184285]'
                            : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#0095D9] hover:text-[#184285]'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>

                <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
                  {(lbTab === 'runs' || lbTab === 'sixes') && (
                    <>
                      <div className="px-4 py-3 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                          {lbTab === 'runs'
                            ? 'Batting — Most Runs'
                            : 'Batting — Most Sixes'}
                        </h2>
                        <span className="text-[11px] text-[#64748B]">
                          Sorted by {lbTab === 'runs' ? 'Runs' : 'Sixes'}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm border-collapse">
                          <thead>
                            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                              <th className="py-2.5 pl-4 pr-2 text-left">#</th>
                              <th className="py-2.5 px-3 text-left">PLAYER</th>
                              <th className="py-2.5 px-2 text-right">MAT</th>
                              <th className="py-2.5 px-2 text-right">INNS</th>
                              <th className="py-2.5 px-2.5 text-right">RUNS</th>
                              <th className="py-2.5 px-2.5 text-right">HS</th>
                              <th className="py-2.5 px-2.5 text-right">AVG</th>
                              <th className="py-2.5 px-2.5 text-right">SR</th>
                              <th className="py-2.5 pr-4 pl-2.5 text-right">
                                4s/6s
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {(lbTab === 'runs'
                              ? leaderboards.mostRuns
                              : leaderboards.mostSixes
                            ).length === 0 ? (
                              <tr>
                                <td
                                  colSpan={9}
                                  className="py-10 text-center text-xs text-[#64748B]"
                                >
                                  Play or simulate fixtures to populate batting leaderboards.
                                </td>
                              </tr>
                            ) : (
                              (lbTab === 'runs'
                                ? leaderboards.mostRuns
                                : leaderboards.mostSixes
                              )
                                .slice(0, 25)
                                .map((b, i) => (
                                  <tr
                                    key={b.playerId}
                                    className="hover:bg-[#F8FAFC] transition-colors"
                                  >
                                    <td className="py-3 pl-4 pr-2 font-mono tabular-nums text-xs">
                                      <span
                                        className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${
                                          i === 0
                                            ? 'bg-[#184285] text-white'
                                            : 'bg-[#F1F5F9] text-[#475569]'
                                        }`}
                                      >
                                        {i + 1}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-[#1E293B]">
                                          {b.playerName}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-[#ECEFF3] border border-[#E2E8F0] font-mono text-[10px] font-bold text-[#184285]">
                                          {b.teamShortCode}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#64748B]">
                                      {b.matches}
                                    </td>
                                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#475569]">
                                      {b.innings}
                                    </td>
                                    <td
                                      className={`py-3 px-2.5 text-right font-mono tabular-nums font-bold ${
                                        lbTab === 'runs'
                                          ? 'text-[#184285]'
                                          : 'text-[#1E293B]'
                                      }`}
                                    >
                                      {b.runs}
                                    </td>
                                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                                      {b.highestScore}
                                      {b.highestNotOut ? '*' : ''}
                                    </td>
                                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                                      {b.average.toFixed(1)}
                                    </td>
                                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                                      {b.strikeRate.toFixed(1)}
                                    </td>
                                    <td className="py-3 pr-4 pl-2.5 text-right font-mono tabular-nums font-semibold">
                                      <span className="text-[#475569]">
                                        {b.fours}
                                      </span>
                                      <span className="text-[#94A3B8]">/</span>
                                      <span
                                        className={
                                          lbTab === 'sixes'
                                            ? 'text-[#0095D9] font-extrabold'
                                            : 'text-[#184285]'
                                        }
                                      >
                                        {b.sixes}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {(lbTab === 'wickets' || lbTab === 'economy') && (
                    <>
                      <div className="px-4 py-3 bg-[#ECEFF3] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                          {lbTab === 'wickets'
                            ? 'Bowling — Most Wickets'
                            : 'Bowling — Best Economy Rate'}
                        </h2>
                        {lbTab === 'economy' && (
                          <span className="text-[11px] text-[#64748B]">
                            Minimum 2.0 overs bowled when available
                          </span>
                        )}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm border-collapse">
                          <thead>
                            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                              <th className="py-2.5 pl-4 pr-2 text-left">#</th>
                              <th className="py-2.5 px-3 text-left">PLAYER</th>
                              <th className="py-2.5 px-2 text-right">MAT</th>
                              <th className="py-2.5 px-2.5 text-right">OVERS</th>
                              <th className="py-2.5 px-2.5 text-right">WKTS</th>
                              <th className="py-2.5 px-2.5 text-right">BBI</th>
                              <th className="py-2.5 px-2.5 text-right">ECON</th>
                              <th className="py-2.5 pr-4 pl-2.5 text-right">
                                AVG
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {(lbTab === 'wickets'
                              ? leaderboards.mostWickets
                              : leaderboards.bestEconomy
                            ).length === 0 ? (
                              <tr>
                                <td
                                  colSpan={8}
                                  className="py-10 text-center text-xs text-[#64748B]"
                                >
                                  Play or simulate fixtures to populate bowling leaderboards.
                                </td>
                              </tr>
                            ) : (
                              (lbTab === 'wickets'
                                ? leaderboards.mostWickets
                                : leaderboards.bestEconomy
                              )
                                .slice(0, 25)
                                .map((bw, i) => (
                                  <tr
                                    key={bw.playerId}
                                    className="hover:bg-[#F8FAFC] transition-colors"
                                  >
                                    <td className="py-3 pl-4 pr-2 font-mono tabular-nums text-xs">
                                      <span
                                        className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${
                                          i === 0
                                            ? 'bg-[#184285] text-white'
                                            : 'bg-[#F1F5F9] text-[#475569]'
                                        }`}
                                      >
                                        {i + 1}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-[#1E293B]">
                                          {bw.playerName}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-[#ECEFF3] border border-[#E2E8F0] font-mono text-[10px] font-bold text-[#184285]">
                                          {bw.teamShortCode}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#64748B]">
                                      {bw.matches}
                                    </td>
                                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                                      {bw.oversDisplay}
                                    </td>
                                    <td
                                      className={`py-3 px-2.5 text-right font-mono tabular-nums font-bold ${
                                        lbTab === 'wickets'
                                          ? 'text-[#184285]'
                                          : 'text-[#1E293B]'
                                      }`}
                                    >
                                      {bw.wickets}
                                    </td>
                                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                                      {bw.bestDisplay}
                                    </td>
                                    <td
                                      className={`py-3 px-2.5 text-right font-mono tabular-nums font-bold ${
                                        lbTab === 'economy'
                                          ? 'text-[#0095D9]'
                                          : 'text-[#475569]'
                                      }`}
                                    >
                                      {bw.economy.toFixed(2)}
                                    </td>
                                    <td className="py-3 pr-4 pl-2.5 text-right font-mono tabular-nums text-[#475569]">
                                      {bw.wickets > 0
                                        ? bw.average.toFixed(1)
                                        : '—'}
                                    </td>
                                  </tr>
                                ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {lbTab === 'mvp' && (
                    <>
                      <div className="px-4 py-3 bg-[#ECEFF3] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                          Tournament MVP Standings
                        </h2>
                        <span className="text-[11px] text-[#64748B]">
                          Runs + Boundaries + Wickets + Maidens + Fielding + POTM (+25)
                        </span>
                      </div>
                      <div className="overflow-x-auto modal-scroll">
                        <table className="w-full text-sm border-collapse">
                          <thead>
                            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                              <th className="py-2.5 pl-4 pr-2 text-left">#</th>
                              <th className="py-2.5 px-3 text-left">PLAYER</th>
                              <th className="py-2.5 px-2 text-right">MAT</th>
                              <th className="py-2.5 px-2 text-right">RUNS</th>
                              <th className="py-2.5 px-2 text-right">WKTS</th>
                              <th className="py-2.5 px-2 text-right whitespace-nowrap">
                                FLD
                              </th>
                              <th className="py-2.5 px-2 text-right whitespace-nowrap">
                                POTM
                              </th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                                BAT / BOWL / FLD / POTM
                              </th>
                              <th className="py-2.5 pr-4 pl-2.5 text-right whitespace-nowrap">
                                MVP PTS
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {leaderboards.mvp.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={9}
                                  className="py-10 text-center text-xs text-[#64748B]"
                                >
                                  Play or simulate fixtures to populate tournament MVP rankings.
                                </td>
                              </tr>
                            ) : (
                              leaderboards.mvp.slice(0, 25).map((m, i) => (
                                <tr
                                  key={m.playerId}
                                  className="hover:bg-[#F8FAFC] transition-colors"
                                >
                                  <td className="py-3 pl-4 pr-2 font-mono tabular-nums text-xs">
                                    <span
                                      className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${
                                        i === 0
                                          ? 'bg-[#184285] text-white'
                                          : 'bg-[#F1F5F9] text-[#475569]'
                                      }`}
                                    >
                                      {i + 1}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-[#1E293B]">
                                        {m.playerName}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-[#ECEFF3] border border-[#E2E8F0] font-mono text-[10px] font-bold text-[#184285]">
                                        {m.teamShortCode}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono tabular-nums text-[#64748B]">
                                    {m.matches}
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono tabular-nums text-[#1E293B]">
                                    {m.runs}
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono tabular-nums text-[#1E293B]">
                                    {m.wickets}
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono tabular-nums text-[#475569]">
                                    {m.catchesAndStumpings + m.runOuts}
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono tabular-nums text-[#475569]">
                                    {m.potmAwards}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                                    {m.battingPoints} / {m.bowlingPoints} /{' '}
                                    {m.fieldingPoints} / {m.potmPoints}
                                  </td>
                                  <td className="py-3 pr-4 pl-2.5 text-right font-mono tabular-nums font-extrabold text-[#184285]">
                                    {m.totalPoints}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* TOURNAMENT SETTINGS & EXPORTS MODAL */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tournament Settings and Exports"
        >
          <div className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-4 bg-[#184285] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#9BD2E9]" />
                <h2 className="font-display text-base font-bold">
                  Tournament Options &amp; Exports
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1.5 text-[#9BD2E9] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll flex flex-col gap-3.5 text-xs">
              {store.tournaments.length > 0 && activeTournament && (
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                  <div className="px-4 py-2 bg-[#ECEFF3] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Active Tournament
                  </div>
                  <div className="p-3.5 flex flex-col gap-2.5">
                    <select
                      aria-label="Select tournament"
                      value={activeTournament.id}
                      onChange={(e) =>
                        onUpdateStore({
                          ...store,
                          activeTournamentId: e.target.value,
                        })
                      }
                      className="min-h-[40px] px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-xs font-semibold text-[#1E293B]"
                    >
                      {store.tournaments.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.season})
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Match Format &amp; Overs</span>
                      <span className="font-mono font-bold text-[#184285]">
                        {activeTournament.matchFormat} ·{' '}
                        {activeTournament.totalOvers} Ov (Max{' '}
                        {activeTournament.maxOversPerBowler}/bowler)
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <div className="px-4 py-2 bg-[#ECEFF3] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Actions &amp; Exports
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsModal(false);
                    setSavedTeams(loadSavedTeams());
                    setShowCreateModal(true);
                  }}
                  className="w-full px-4 py-3 text-left font-bold text-[#184285] hover:bg-[#F8FAFC] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#0095D9]" />
                    Create New Tournament
                  </span>
                </button>

                {activeTournament && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        exportTournamentCsv(activeTournament, brandSettings);
                        setShowSettingsModal(false);
                      }}
                      className="w-full px-4 py-3 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#184285]" />
                      Export Standings &amp; Leaderboards (CSV)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportTournamentJson(activeTournament, brandSettings);
                        setShowSettingsModal(false);
                      }}
                      className="w-full px-4 py-3 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#475569]" />
                      Export Tournament Archive (JSON)
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsModal(false);
                    onOpenBackup();
                  }}
                  className="w-full px-4 py-3 text-left font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                >
                  <Database className="w-4 h-4 text-[#0095D9]" />
                  Offline Workspace Backup / Restore
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD CUSTOM MATCH (+ MATCH) MODAL */}
      {showAddMatchModal && activeTournament && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Match to Tournament"
        >
          <div className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-4 h-14 bg-[#184285] text-white flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowAddMatchModal(false)}
                className="text-xs font-medium text-white/90 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <h2 className="font-display text-base font-bold">
                Add Tournament Match
              </h2>
              <button
                type="button"
                disabled={
                  !addMatchTeamAId ||
                  !addMatchTeamBId ||
                  addMatchTeamAId === addMatchTeamBId
                }
                onClick={handleConfirmAddMatch}
                className="px-3 py-1.5 rounded-lg bg-[#0095D9] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
              >
                Add
              </button>
            </div>

            <div className="flex-1 min-h-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll flex flex-col gap-3 text-xs">
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#1E293B]">Team A</span>
                  <select
                    value={addMatchTeamAId}
                    onChange={(e) => setAddMatchTeamAId(e.target.value)}
                    className="h-9 px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    {activeTournament.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.shortCode})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#1E293B]">Team B</span>
                  <select
                    value={addMatchTeamBId}
                    onChange={(e) => setAddMatchTeamBId(e.target.value)}
                    className="h-9 px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    {activeTournament.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.shortCode})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#1E293B]">Stage</span>
                  <select
                    value={addMatchStage}
                    onChange={(e) =>
                      setAddMatchStage(e.target.value as FixtureStage)
                    }
                    className="h-9 px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    <option value="league">League Stage</option>
                    {activeTournament.format === 'group_knockout' && (
                      <>
                        <option value="group_a">Group A</option>
                        <option value="group_b">Group B</option>
                      </>
                    )}
                    <option value="semi_1">Semi-Final</option>
                    <option value="qualifier_1">Qualifier</option>
                    <option value="eliminator">Eliminator</option>
                    <option value="final">Final</option>
                  </select>
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#1E293B]">Label</span>
                  <input
                    type="text"
                    value={addMatchLabel}
                    onChange={(e) => setAddMatchLabel(e.target.value)}
                    className="h-9 w-44 px-2.5 text-right bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  />
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#1E293B]">Venue</span>
                  <input
                    type="text"
                    value={addMatchVenue}
                    onChange={(e) => setAddMatchVenue(e.target.value)}
                    className="h-9 w-44 px-2.5 text-right bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  />
                </label>
              </div>
              {addMatchTeamAId === addMatchTeamBId && (
                <div className="text-rose-600 font-semibold px-1">
                  Select two different participating teams.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MANUAL KNOCKOUT OVERRIDE MODAL */}
      {overrideFixture && activeTournament && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Knockout Teams Override"
        >
          <div className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-4 h-14 bg-[#184285] text-white flex items-center justify-between">
              <button
                type="button"
                onClick={() => setOverrideFixture(null)}
                className="text-xs font-medium text-white/90 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <h2 className="font-display text-base font-bold truncate">
                {overrideFixture.label} Matchup
              </h2>
              <button
                type="button"
                disabled={
                  !overrideTeamAId ||
                  !overrideTeamBId ||
                  overrideTeamAId === overrideTeamBId
                }
                onClick={handleSaveKnockoutOverride}
                className="px-3 py-1.5 rounded-lg bg-[#0095D9] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
              >
                Save
              </button>
            </div>

            <div className="flex-1 min-h-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll flex flex-col gap-3 text-xs">
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <div className="px-4 py-2 bg-[#ECEFF3] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Assign Teams Manually
                </div>
                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#1E293B]">
                    {overrideFixture.homeSeedLabel ?? 'Home Seed'}
                  </span>
                  <select
                    value={overrideTeamAId}
                    onChange={(e) => setOverrideTeamAId(e.target.value)}
                    className="h-9 px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    {activeTournament.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.shortCode})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#1E293B]">
                    {overrideFixture.awaySeedLabel ?? 'Away Seed'}
                  </span>
                  <select
                    value={overrideTeamBId}
                    onChange={(e) => setOverrideTeamBId(e.target.value)}
                    className="h-9 px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    {activeTournament.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.shortCode})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {overrideFixture.manualTeamsOverride && (
                <button
                  type="button"
                  onClick={handleResetKnockoutOverride}
                  className="min-h-[38px] px-3 py-2 bg-white border border-[#E2E8F0] hover:bg-[#ECEFF3] text-[#475569] font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset to Automatic Points Table Seeding
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FIXTURE ANALYTICS, EXPORTS & EDITORIAL MODAL */}
      {inspectFixture && inspectComputed && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-[14px] w-full max-w-4xl max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 bg-[#184285] text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <SahirEmblem className="w-8 h-8 shrink-0 hidden sm:block" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {inspectFixture.label} · {inspectFixture.config?.title}
                  </h2>
                  <p className="text-xs text-[#9BD2E9] font-medium mt-0.5">
                    {inspectFixture.resultText}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void downloadMatchSummaryPng(
                      inspectComputed,
                      aiCache.editorialByMatch[inspectComputed.config.matchId] ??
                        null,
                      false,
                      brandSettings
                    )
                  }
                  className="px-3 py-1.5 bg-[#0095D9] hover:bg-[#9BD2E9] hover:text-[#184285] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  PNG Card
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadMatchSummaryPdf(
                      inspectComputed,
                      aiCache.editorialByMatch[inspectComputed.config.matchId] ??
                        null,
                      brandSettings
                    )
                  }
                  className="px-3 py-1.5 bg-white hover:bg-[#F8FAFC] text-[#1E293B] text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#D97706]" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportMatchScorecardCsv(
                      inspectComputed,
                      inspectFixture.events,
                      brandSettings
                    )
                  }
                  className="px-3 py-1.5 bg-white hover:bg-[#F8FAFC] text-[#1E293B] text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#184285]" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportMatchScorecardJson(
                      inspectComputed,
                      inspectFixture.events,
                      aiCache.editorialByMatch[inspectComputed.config.matchId] ??
                        null,
                      brandSettings
                    )
                  }
                  className="px-3 py-1.5 bg-white hover:bg-[#F8FAFC] text-[#1E293B] text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#475569]" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => setInspectFixture(null)}
                  className="p-2 text-[#9BD2E9] hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll flex flex-col gap-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[1, 2].map((n) => {
                  const inn = inspectComputed.inningsMap[n];
                  if (!inn) return null;
                  const topBat = [...inn.batters]
                    .filter((b) => b.didBat)
                    .sort((a, b) => b.runs - a.runs)
                    .slice(0, 2);
                  const topBowl = [...inn.bowlers]
                    .filter((bw) => bw.legalBalls > 0)
                    .sort(
                      (a, b) =>
                        b.wickets - a.wickets || a.runsConceded - b.runsConceded
                    )
                    .slice(0, 2);
                  return (
                    <div
                      key={n}
                      className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col gap-2 shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display font-semibold text-sm text-[#1E293B]">
                          {inn.battingTeam.name}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-base text-[#184285]">
                          {inn.runs}/{inn.wickets} ({inn.oversDisplay})
                        </span>
                      </div>
                      <div className="text-xs text-[#475569] font-mono tabular-nums">
                        {topBat
                          .map((b) => `${b.player.shortName} ${b.runs}(${b.balls})`)
                          .join(' · ')}
                      </div>
                      <div className="text-xs text-[#64748B] font-mono tabular-nums">
                        {topBowl
                          .map(
                            (bw) =>
                              `${bw.player.shortName} ${bw.wickets}/${bw.runsConceded} (${bw.oversDisplay})`
                          )
                          .join(' · ')}
                      </div>
                    </div>
                  );
                })}
              </div>

              <PostMatchEditorialCard
                match={inspectComputed}
                editorial={
                  aiCache.editorialByMatch[inspectComputed.config.matchId] ??
                  null
                }
                onSaveEditorial={onSaveEditorial}
              />

              <MatchAnalyticsCharts match={inspectComputed} />
            </div>
          </div>
        </div>
      )}

      {/* TOSS & OPENERS LAUNCH MODAL */}
      {tossFixture && tossTeamA && tossTeamB && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-[14px] w-full max-w-lg max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-4 bg-[#184285] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Coins className="w-4 h-4 text-[#9BD2E9] shrink-0" />
                <h2 className="font-display text-base font-bold text-white truncate">
                  Match Toss &amp; Openers · {tossTeamA.shortCode} vs{' '}
                  {tossTeamB.shortCode}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTossFixture(null)}
                className="p-1.5 text-[#9BD2E9] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll flex flex-col gap-4 text-xs bg-[#F4F6F9]">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5">
                <div className="font-semibold text-[#475569] mb-2">
                  Toss Winner
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[tossTeamA, tossTeamB].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTossWinnerId(t.id)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl font-semibold border cursor-pointer ${
                        tossWinnerId === t.id
                          ? 'bg-[#184285] border-[#184285] text-white'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5">
                <div className="font-semibold text-[#475569] mb-2">
                  Decision
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['bat', 'bowl'] as const).map((dec) => (
                    <button
                      key={dec}
                      type="button"
                      onClick={() => setTossDecision(dec)}
                      className={`min-h-[40px] px-3 py-2 rounded-xl font-semibold border cursor-pointer capitalize ${
                        tossDecision === dec
                          ? 'bg-[#0095D9] border-[#0095D9] text-white'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      Elect to {dec}
                    </button>
                  ))}
                </div>
              </div>

              {tossBatFirstTeam && tossBowlFirstTeam && (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[#475569] font-medium">
                      Striker ({tossBatFirstTeam.shortCode})
                    </span>
                    <select
                      value={strikerId}
                      onChange={(e) => setStrikerId(e.target.value)}
                      className="min-h-[38px] px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                    >
                      {tossBatFirstTeam.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[#475569] font-medium">
                      Non-Striker ({tossBatFirstTeam.shortCode})
                    </span>
                    <select
                      value={nonStrikerId}
                      onChange={(e) => setNonStrikerId(e.target.value)}
                      className="min-h-[38px] px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                    >
                      {tossBatFirstTeam.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[#475569] font-medium">
                      Opening Bowler ({tossBowlFirstTeam.shortCode})
                    </span>
                    <select
                      value={bowlerId}
                      onChange={(e) => setBowlerId(e.target.value)}
                      className="min-h-[38px] px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                    >
                      {tossBowlFirstTeam.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortName}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTossFixture(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-white border border-[#E2E8F0] rounded-xl cursor-pointer hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmTossLaunch}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#184285] hover:bg-[#256BB2] rounded-xl cursor-pointer"
                >
                  Start Live Scoring
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE TOURNAMENT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-[14px] w-full max-w-2xl max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-4 bg-[#184285] text-white flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Create New Tournament
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-[#9BD2E9] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-5 overflow-y-auto modal-scroll flex flex-col gap-5 text-xs">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-[#475569]">
                    Tournament Name
                  </span>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Sahir Associates Cup"
                    className="min-h-[40px] px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold text-[#475569]">
                    Match Format
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['T20', 'ODI', 'CUSTOM'] as MatchFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          setNewMatchFormat(fmt);
                          const tpl = FORMAT_TEMPLATES[fmt];
                          setNewOvers(tpl.totalOvers);
                          setNewMaxBowler(tpl.maxOversPerBowler);
                        }}
                        className={`min-h-[40px] rounded-xl font-bold border cursor-pointer ${
                          newMatchFormat === fmt
                            ? 'bg-[#184285] border-[#184285] text-white'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </label>
              </div>

              {newMatchFormat === 'CUSTOM' && (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-semibold text-[#475569]">
                      Overs per Innings
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={newOvers}
                      onChange={(e) => {
                        const ov = Math.max(1, Number(e.target.value) || 1);
                        setNewOvers(ov);
                        setNewMaxBowler(suggestMaxOversPerBowler(ov));
                      }}
                      className="min-h-[40px] px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl font-mono text-[#1E293B]"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-semibold text-[#475569]">
                      Max Overs / Bowler
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={newOvers}
                      value={newMaxBowler}
                      onChange={(e) =>
                        setNewMaxBowler(
                          Math.max(1, Number(e.target.value) || 1)
                        )
                      }
                      className="min-h-[40px] px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl font-mono text-[#1E293B]"
                    />
                  </label>
                </div>
              )}

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                <div className="font-semibold text-[#475569] mb-2">
                  Tournament Structure
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      'round_robin',
                      'group_knockout',
                      'ipl_playoffs',
                    ] as TournamentFormat[]
                  ).map((fmt) => {
                    const meta = TOURNAMENT_FORMAT_META[fmt];
                    const active = newFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setNewFormat(fmt)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#EFF6FF] border-[#0095D9]'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#94A3B8]'
                        }`}
                      >
                        <div className="font-semibold text-[#1E293B]">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-1">
                          {meta.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <label className="mt-3 inline-flex items-center gap-2 text-[#475569] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newDoubleRR}
                    onChange={(e) => setNewDoubleRR(e.target.checked)}
                    className="accent-[#184285]"
                  />
                  <span>Double round-robin (home &amp; away fixtures)</span>
                </label>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-[#475569]">
                    Select Participating Teams ({selectedTeamIds.length} selected ·
                    min {TOURNAMENT_FORMAT_META[newFormat].minTeams})
                  </span>
                </div>
                {savedTeams.length === 0 ? (
                  <div className="p-3 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-xl text-[#64748B] text-xs">
                    No saved teams in your library yet. Add participating teams below to generate fixtures.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {savedTeams.map((team) => {
                      const checked = selectedTeamIds.includes(team.id);
                      return (
                        <button
                          key={team.id}
                          type="button"
                          onClick={() =>
                            setSelectedTeamIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== team.id)
                                : [...prev, team.id]
                            )
                          }
                          className={`min-h-[42px] px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer ${
                            checked
                              ? 'bg-[#EFF6FF] border-[#0095D9] text-[#184285] font-semibold'
                              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <span
                              className="w-2.5 h-2.5 rounded-sm"
                              style={{ backgroundColor: team.color }}
                            />
                            {team.name}
                          </span>
                          <span className="font-mono text-[11px]">
                            {team.shortCode}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 p-2.5 bg-[#F4F6F9] border border-[#E2E8F0] rounded-xl">
                  <input
                    type="text"
                    value={quickTeamName}
                    onChange={(e) => setQuickTeamName(e.target.value)}
                    placeholder="Team name (e.g. City Strikers)"
                    className="flex-1 min-w-[160px] min-h-[36px] px-2.5 bg-white border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  />
                  <input
                    type="text"
                    value={quickTeamCode}
                    onChange={(e) =>
                      setQuickTeamCode(e.target.value.toUpperCase())
                    }
                    maxLength={4}
                    placeholder="CODE"
                    className="w-20 min-h-[36px] px-2.5 bg-white border border-[#CBD5E1] rounded-lg font-mono text-[#1E293B]"
                  />
                  <button
                    type="button"
                    onClick={handleAddQuickTeam}
                    className="min-h-[36px] px-3 bg-[#184285] hover:bg-[#256BB2] text-white font-semibold rounded-lg cursor-pointer"
                  >
                    + Add Team
                  </button>
                </div>
              </div>
            </div>

            <div className="shrink-0 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-white border-t border-[#E2E8F0] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl cursor-pointer hover:bg-[#ECEFF3]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  selectedTeamIds.length <
                  TOURNAMENT_FORMAT_META[newFormat].minTeams
                }
                onClick={handleCreateTournament}
                className="px-5 py-2 text-xs font-bold text-white bg-[#184285] hover:bg-[#256BB2] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl cursor-pointer"
              >
                Create &amp; Generate Fixtures
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
