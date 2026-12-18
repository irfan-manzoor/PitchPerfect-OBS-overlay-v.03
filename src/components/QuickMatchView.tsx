import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  Coins,
  Equal,
  Minus,
  MoreVertical,
  Plus,
  Save,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  buildDefaultCustomPowerplays,
  FORMAT_TEMPLATES,
  suggestMaxOversPerBowler,
} from '../engine/formats';
import {
  getPlayerRoleTags,
  loadSavedTeams,
  saveTeamsLibrary,
} from '../engine/seed';
import {
  CatchRuleVersion,
  MatchConfig,
  MatchFormat,
  MatchRulesSettings,
  Player,
  Team,
} from '../engine/types';
import { SahirEmblem } from './SahirBrand';
import { cloneTeamWithNewIds, TeamPickerModal } from './TeamPickerModal';

interface QuickMatchViewProps {
  currentConfig: MatchConfig;
  seedConfig?: MatchConfig | null;
  onStartMatch: (payload: {
    config: MatchConfig;
    strikerId: string;
    nonStrikerId: string;
    bowlerId: string;
  }) => void;
  onCancel: () => void;
}

type SetupScreen = 'setup' | 'lineup' | 'toss';

function makeShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Player';
  return `${parts[0][0].toUpperCase()}. ${parts.slice(1).join(' ')}`;
}

function getDefaultLocalDateTime(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function cloneTeam(t: Team): Team {
  return {
    ...t,
    players: t.players.map((p) => ({ ...p })),
    substitutes: (t.substitutes ?? []).map((s) => ({ ...s })),
  };
}

function resizeTeamXI(team: Team, targetSize: number): Team {
  const safeTarget = Math.max(2, Math.min(15, targetSize));
  const current = team.players.map((p) => ({ ...p }));
  let subs = (team.substitutes ?? []).map((s) => ({ ...s }));

  if (current.length > safeTarget) {
    const kept = current.slice(0, safeTarget);
    const overflow = current
      .slice(safeTarget)
      .map((p) => ({ ...p, isSubstitute: true }));
    subs = [...overflow, ...subs];
    const capOk = kept.some((p) => p.id === team.captainId);
    const wkOk = kept.some((p) => p.id === team.wicketkeeperId);
    return {
      ...team,
      players: kept,
      substitutes: subs,
      captainId: capOk ? team.captainId : kept[0]?.id,
      wicketkeeperId: wkOk ? team.wicketkeeperId : kept[kept.length - 1]?.id,
    };
  }

  while (current.length < safeTarget && subs.length > 0) {
    const promoted = subs.shift()!;
    current.push({ ...promoted, isSubstitute: false });
  }

  while (current.length < safeTarget) {
    const num = current.length + 1;
    const role: Player['role'] =
      num === 5 ? 'keeper' : num <= 4 ? 'batter' : num <= 7 ? 'all_rounder' : 'bowler';
    current.push({
      id: `${team.shortCode.toLowerCase()}_${Date.now().toString(36).slice(-3)}_${num}`,
      name: `${team.shortCode} Player ${num}`,
      shortName: `${team.shortCode} ${num}`,
      role,
      battingStyle: 'RHB',
      bowlingStyle: role === 'bowler' || role === 'all_rounder' ? 'RM' : undefined,
    });
  }

  return {
    ...team,
    players: current,
    substitutes: subs,
  };
}

const SwitchToggle: React.FC<{
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}> = ({ checked, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
      checked ? 'bg-[#0095D9]' : 'bg-[#CBD5E1]'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

const StepperRowControl: React.FC<{
  value: number;
  min: number;
  max: number;
  label: string;
  onChange: (next: number) => void;
}> = ({ value, min, max, label, onChange }) => (
  <div className="flex items-center gap-2 shrink-0">
    <button
      type="button"
      aria-label={`Decrease ${label}`}
      disabled={value <= min}
      onClick={() => onChange(Math.max(min, value - 1))}
      className="w-9 h-9 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] disabled:opacity-35 flex items-center justify-center text-[#1E293B] cursor-pointer"
    >
      <Minus className="w-4 h-4" />
    </button>
    <span className="w-8 text-center font-mono tabular-nums text-sm font-bold text-[#184285]">
      {value}
    </span>
    <button
      type="button"
      aria-label={`Increase ${label}`}
      disabled={value >= max}
      onClick={() => onChange(Math.min(max, value + 1))}
      className="w-9 h-9 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] disabled:opacity-35 flex items-center justify-center text-[#1E293B] cursor-pointer"
    >
      <Plus className="w-4 h-4" />
    </button>
  </div>
);

export const QuickMatchView: React.FC<QuickMatchViewProps> = ({
  currentConfig,
  seedConfig,
  onStartMatch,
  onCancel,
}) => {
  const baseConfig = seedConfig ?? currentConfig;
  const [savedTeams, setSavedTeams] = useState<Team[]>(() => loadSavedTeams());
  const [screen, setScreen] = useState<SetupScreen>('setup');

  // Screen 1: Teams, Format, Rules, Match Info
  const [teamA, setTeamA] = useState<Team>(() =>
    seedConfig
      ? cloneTeam(seedConfig.teamA)
      : cloneTeam(savedTeams[0] ?? currentConfig.teamA)
  );
  const [teamB, setTeamB] = useState<Team>(() =>
    seedConfig
      ? cloneTeam(seedConfig.teamB)
      : cloneTeam(savedTeams[1] ?? currentConfig.teamB)
  );
  const [pickerSide, setPickerSide] = useState<'A' | 'B' | null>(null);

  const [format, setFormat] = useState<MatchFormat>(baseConfig.format || 'T20');
  const [totalOvers, setTotalOvers] = useState<number>(
    baseConfig.totalOvers || 20
  );
  const [maxOversPerBowler, setMaxOversPerBowler] = useState<number>(
    baseConfig.maxOversPerBowler || 4
  );
  const [playersPerSide, setPlayersPerSide] = useState<number>(
    baseConfig.teamA.players.length || 11
  );
  const [catchRuleVersion] = useState<CatchRuleVersion>(
    baseConfig.catchRuleVersion || 'modern_2022'
  );
  const [rules, setRules] = useState<Required<MatchRulesSettings>>({
    superOverEnabled: baseConfig.rules?.superOverEnabled ?? true,
    wideValue: baseConfig.rules?.wideValue ?? 1,
    wideFinalOverValue: baseConfig.rules?.wideFinalOverValue ?? 1,
    noballValue: baseConfig.rules?.noballValue ?? 1,
    noballFinalOverValue: baseConfig.rules?.noballFinalOverValue ?? 1,
    rebowlWides: baseConfig.rules?.rebowlWides ?? true,
    rebowlNoballs: baseConfig.rules?.rebowlNoballs ?? true,
  });

  const [venue, setVenue] = useState<string>(
    baseConfig.venue || 'Main Ground'
  );
  const [scheduledAt, setScheduledAt] = useState<string>(
    seedConfig ? getDefaultLocalDateTime() : baseConfig.scheduledAt || getDefaultLocalDateTime()
  );
  const [scorerName, setScorerName] = useState<string>(
    baseConfig.scorerName || ''
  );

  // Screen 2: Playing XI Lineup & Roles
  const [lineupSide, setLineupSide] = useState<'A' | 'B'>('A');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [actionSheetPlayer, setActionSheetPlayer] = useState<Player | null>(null);
  const [editNameInput, setEditNameInput] = useState('');
  const [editRoleInput, setEditRoleInput] = useState<Player['role']>('batter');
  const [showManageSquad, setShowManageSquad] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerRole, setNewPlayerRole] = useState<Player['role']>('batter');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Screen 3: Coin Toss & Opening Selection
  const [tossWinnerId, setTossWinnerId] = useState<string>(teamA.id);
  const [tossDecision, setTossDecision] = useState<'bat' | 'bowl'>('bat');
  const [isFlipping, setIsFlipping] = useState<boolean>(false);
  const [coinFace, setCoinFace] = useState<'HEADS' | 'TAILS' | null>(null);
  const [flipRotation, setFlipRotation] = useState<number>(0);

  const [strikerId, setStrikerId] = useState<string>('');
  const [nonStrikerId, setNonStrikerId] = useState<string>('');
  const [openingBowlerId, setOpeningBowlerId] = useState<string>('');

  const activeLineupTeam = lineupSide === 'A' ? teamA : teamB;
  const setActiveLineupTeam = lineupSide === 'A' ? setTeamA : setTeamB;

  const effectiveTossWinnerId =
    tossWinnerId === teamA.id || tossWinnerId === teamB.id
      ? tossWinnerId
      : teamA.id;

  const battingFirstTeam = useMemo(() => {
    const winnerIsA = effectiveTossWinnerId === teamA.id;
    if (tossDecision === 'bat') return winnerIsA ? teamA : teamB;
    return winnerIsA ? teamB : teamA;
  }, [effectiveTossWinnerId, tossDecision, teamA, teamB]);

  const bowlingFirstTeam = useMemo(
    () => (battingFirstTeam.id === teamA.id ? teamB : teamA),
    [battingFirstTeam, teamA, teamB]
  );

  const tossWinnerTeam =
    effectiveTossWinnerId === teamA.id ? teamA : teamB;

  const effectiveStrikerId =
    battingFirstTeam.players.some((p) => p.id === strikerId)
      ? strikerId
      : battingFirstTeam.players[0]?.id ?? '';

  const effectiveNonStrikerId =
    battingFirstTeam.players.some(
      (p) => p.id === nonStrikerId && p.id !== effectiveStrikerId
    )
      ? nonStrikerId
      : battingFirstTeam.players.find((p) => p.id !== effectiveStrikerId)?.id ?? '';

  const defaultBowler =
    [...bowlingFirstTeam.players]
      .reverse()
      .find((p) => p.role === 'bowler' || p.role === 'all_rounder')?.id ??
    bowlingFirstTeam.players[bowlingFirstTeam.players.length - 1]?.id ??
    '';

  const effectiveBowlerId =
    bowlingFirstTeam.players.some((p) => p.id === openingBowlerId)
      ? openingBowlerId
      : defaultBowler;

  const canStartMatch =
    Boolean(effectiveStrikerId) &&
    Boolean(effectiveNonStrikerId) &&
    Boolean(effectiveBowlerId) &&
    effectiveStrikerId !== effectiveNonStrikerId &&
    battingFirstTeam.players.length >= 2 &&
    bowlingFirstTeam.players.length >= 1;

  // Screen 1 Handlers
  const handleSwapTeams = () => {
    const prevA = teamA;
    const prevB = teamB;
    setTeamA(prevB);
    setTeamB(prevA);
  };

  const handleFormatPick = (next: MatchFormat) => {
    setFormat(next);
    if (next !== 'CUSTOM') {
      const tpl = FORMAT_TEMPLATES[next];
      setTotalOvers(tpl.totalOvers);
      setMaxOversPerBowler(tpl.maxOversPerBowler);
    }
  };

  const handlePlayersPerSideChange = (nextSize: number) => {
    const safe = Math.max(5, Math.min(15, nextSize));
    setPlayersPerSide(safe);
    setTeamA((prev) => resizeTeamXI(prev, safe));
    setTeamB((prev) => resizeTeamXI(prev, safe));
  };

  const handleSaveTeamToLibrary = (teamToSave: Team) => {
    const idx = savedTeams.findIndex((t) => t.id === teamToSave.id);
    const next =
      idx >= 0
        ? savedTeams.map((t, i) => (i === idx ? cloneTeam(teamToSave) : t))
        : [...savedTeams, cloneTeam(teamToSave)];
    setSavedTeams(next);
    saveTeamsLibrary(next);
    setSavedNotice(`Saved ${teamToSave.name} to team library`);
    setTimeout(() => setSavedNotice(null), 2400);
  };

  const handlePickerSelect = (
    side: 'A' | 'B',
    chosen: Team,
    shouldSaveToLibrary?: boolean
  ) => {
    const other = side === 'A' ? teamB : teamA;
    let finalTeam = chosen;
    if (finalTeam.id === other.id) {
      finalTeam = cloneTeamWithNewIds(finalTeam, side);
    }
    if (shouldSaveToLibrary) {
      const nextLib = [...savedTeams.filter((t) => t.id !== finalTeam.id), cloneTeam(finalTeam)];
      setSavedTeams(nextLib);
      saveTeamsLibrary(nextLib);
    }
    if (side === 'A') {
      if (effectiveTossWinnerId === teamA.id) setTossWinnerId(finalTeam.id);
      setTeamA(finalTeam);
    } else {
      if (effectiveTossWinnerId === teamB.id) setTossWinnerId(finalTeam.id);
      setTeamB(finalTeam);
    }
    setPlayersPerSide(finalTeam.players.length);
  };

  // Screen 2 Handlers (Drag Reorder + Action Sheet + Squad Manage)
  const reorderPlayer = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setActiveLineupTeam((prev) => {
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.players.length ||
        toIdx >= prev.players.length
      ) {
        return prev;
      }
      const next = [...prev.players];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, players: next };
    });
  };

  const handleHandlePointerDown = (
    idx: number,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragIdx(idx);
  };

  const handleHandlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (dragIdx === null) return;
    const y = e.clientY;
    for (let i = 0; i < activeLineupTeam.players.length; i++) {
      const el = rowRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom) {
        if (i !== dragIdx) {
          reorderPlayer(dragIdx, i);
          setDragIdx(i);
        }
        break;
      }
    }
  };

  const handleHandlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragIdx(null);
  };

  const openPlayerActionSheet = (p: Player) => {
    setActionSheetPlayer(p);
    setEditNameInput(p.name);
    setEditRoleInput(p.role);
  };

  const setCaptainOnTeam = (playerId: string) => {
    setActiveLineupTeam((prev) => ({
      ...prev,
      captainId: playerId,
      players: prev.players.map((pl) => ({ ...pl, isCaptain: pl.id === playerId })),
    }));
  };

  const setWicketkeeperOnTeam = (playerId: string) => {
    setActiveLineupTeam((prev) => ({
      ...prev,
      wicketkeeperId: playerId,
      players: prev.players.map((pl) => ({
        ...pl,
        isWicketkeeper: pl.id === playerId,
      })),
    }));
  };

  const removePlayerFromXI = (playerId: string) => {
    setActiveLineupTeam((prev) => {
      if (prev.players.length <= 2) return prev;
      const removed = prev.players.find((p) => p.id === playerId);
      const nextPlayers = prev.players.filter((p) => p.id !== playerId);
      const nextSubs = removed
        ? [...(prev.substitutes ?? []), { ...removed, isSubstitute: true }]
        : prev.substitutes ?? [];
      return {
        ...prev,
        players: nextPlayers,
        substitutes: nextSubs,
        captainId:
          prev.captainId === playerId ? nextPlayers[0]?.id : prev.captainId,
        wicketkeeperId:
          prev.wicketkeeperId === playerId
            ? nextPlayers[nextPlayers.length - 1]?.id
            : prev.wicketkeeperId,
      };
    });
  };

  const savePlayerEdits = () => {
    if (!actionSheetPlayer) return;
    const trimmed = editNameInput.trim();
    if (!trimmed) return;
    setActiveLineupTeam((prev) => ({
      ...prev,
      players: prev.players.map((pl) =>
        pl.id === actionSheetPlayer.id
          ? {
              ...pl,
              name: trimmed,
              shortName: makeShortName(trimmed),
              role: editRoleInput,
            }
          : pl
      ),
    }));
    setActionSheetPlayer(null);
  };

  const promoteBenchPlayer = (subId: string) => {
    setActiveLineupTeam((prev) => {
      const sub = (prev.substitutes ?? []).find((s) => s.id === subId);
      if (!sub) return prev;
      return {
        ...prev,
        players: [...prev.players, { ...sub, isSubstitute: false }],
        substitutes: (prev.substitutes ?? []).filter((s) => s.id !== subId),
      };
    });
  };

  const addQuickSquadPlayer = () => {
    const trimmed = newPlayerName.trim();
    if (!trimmed) return;
    const created: Player = {
      id: `${activeLineupTeam.shortCode.toLowerCase()}_${Date.now().toString(36)}`,
      name: trimmed,
      shortName: makeShortName(trimmed),
      role: newPlayerRole,
      battingStyle: 'RHB',
      bowlingStyle:
        newPlayerRole === 'bowler' || newPlayerRole === 'all_rounder'
          ? 'RM'
          : undefined,
      isSubstitute: false,
    };
    setActiveLineupTeam((prev) => ({
      ...prev,
      players: [...prev.players, created],
    }));
    setNewPlayerName('');
  };

  // Screen 3 Handlers
  const triggerCoinFlip = () => {
    if (isFlipping) return;
    setIsFlipping(true);
    setFlipRotation((r) => r + 1080);
    const face: 'HEADS' | 'TAILS' = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
    const winner = face === 'HEADS' ? teamA.id : teamB.id;
    setTimeout(() => {
      setCoinFace(face);
      setTossWinnerId(winner);
      setIsFlipping(false);
    }, 620);
  };

  const handleLaunchMatch = () => {
    if (!canStartMatch) return;
    const safeOvers = Math.max(1, Math.min(100, totalOvers));
    const safeMaxBowler = Math.max(1, Math.min(safeOvers, maxOversPerBowler));
    const powerplays =
      format === 'CUSTOM'
        ? buildDefaultCustomPowerplays(safeOvers)
        : FORMAT_TEMPLATES[format].powerplays.map((p) => ({ ...p }));

    const config: MatchConfig = {
      matchId: `match_${Date.now().toString(36)}`,
      title: `${teamA.name} vs ${teamB.name}`,
      venue: venue.trim() || 'Main Ground',
      scheduledAt: scheduledAt || undefined,
      scorerName: scorerName.trim() || undefined,
      format,
      totalOvers: safeOvers,
      maxOversPerBowler: safeMaxBowler,
      powerplays,
      teamA,
      teamB,
      battingFirstTeamId: battingFirstTeam.id,
      tossWinnerTeamId: effectiveTossWinnerId,
      tossDecision,
      catchRuleVersion,
      rules: { ...rules },
      dlsOverride: {
        enabled: false,
        revisedOvers: safeOvers,
        revisedTarget: 120,
        note: '',
      },
    };

    onStartMatch({
      config,
      strikerId: effectiveStrikerId,
      nonStrikerId: effectiveNonStrikerId,
      bowlerId: effectiveBowlerId,
    });
  };

  return (
    <div className="min-h-[100dvh] bg-[#F4F6F9] text-[#1E293B] flex flex-col overflow-x-clip">
      {/* Dedicated Screen Header Bar (#184285) */}
      <header className="sticky top-0 z-30 bg-[#184285] text-white border-b border-[#12336B] shadow-sm pt-[env(safe-area-inset-top)]">
        <div className="max-w-5xl mx-auto h-14 px-3 sm:px-6 flex items-center justify-between gap-3">
          {screen === 'setup' ? (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[40px] px-2.5 text-sm font-semibold text-white/90 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setScreen(screen === 'toss' ? 'lineup' : 'setup')}
              className="min-h-[40px] px-2.5 text-sm font-semibold text-white/90 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Back
            </button>
          )}

          {/* Center Title + Sahir Associates Mark */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center bg-white rounded-md p-1 shadow-xs shrink-0">
              <SahirEmblem className="w-4 h-4" />
            </span>
            <div className="text-center sm:text-left min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {screen === 'setup'
                  ? 'New Match'
                  : screen === 'lineup'
                    ? activeLineupTeam.name
                    : 'Toss & Openers'}
              </h1>
            </div>
          </div>

          {/* Right Primary Action */}
          {screen === 'setup' && (
            <button
              type="button"
              onClick={() => {
                setLineupSide('A');
                setShowManageSquad(false);
                setScreen('lineup');
              }}
              className="min-h-[36px] px-4 py-1.5 text-sm font-bold text-[#184285] bg-white hover:bg-[#EFF6FF] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Next
            </button>
          )}
          {screen === 'lineup' && (
            <button
              type="button"
              onClick={() => setScreen('toss')}
              className="min-h-[36px] px-4 py-1.5 text-sm font-bold text-[#184285] bg-white hover:bg-[#EFF6FF] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Done
            </button>
          )}
          {screen === 'toss' && (
            <button
              type="button"
              disabled={!canStartMatch}
              onClick={handleLaunchMatch}
              className="min-h-[36px] px-3.5 py-1.5 text-xs sm:text-sm font-bold text-[#070E1A] bg-[#9BD2E9] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
            >
              Start Match
            </button>
          )}
        </div>

        {/* Quiet Step Progress Strip */}
        <div className="bg-[#12336B]/85 border-t border-white/10">
          <div className="max-w-5xl mx-auto px-3 sm:px-6 h-8 flex items-center justify-center gap-4 sm:gap-8 text-[11px] font-semibold">
            {(
              [
                ['setup', '1. Match Setup'],
                ['lineup', '2. Playing XI'],
                ['toss', '3. Toss & Openers'],
              ] as [SetupScreen, string][]
            ).map(([id, lbl]) => {
              const active = screen === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setScreen(id)}
                  className={`cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? 'text-[#9BD2E9] font-bold'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 py-5 pb-24 sm:pb-12">
        {/* ==================== SCREEN 1: QUICK MATCH SETUP ==================== */}
        {screen === 'setup' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: TEAMS + MATCH INFO */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* TEAMS Section */}
              <section className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Teams
                  </h2>
                  <button
                    type="button"
                    onClick={handleSwapTeams}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#184285] hover:text-[#0095D9] cursor-pointer whitespace-nowrap"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    Swap Teams
                  </button>
                </div>

                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0] shadow-xs">
                  {/* Home / Team A Row */}
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPickerSide('A')}
                      className="flex-1 flex items-center gap-3 text-left min-w-0 cursor-pointer group"
                    >
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-extrabold text-white shrink-0 shadow-xs"
                        style={{ backgroundColor: teamA.color || '#184285' }}
                      >
                        {teamA.shortCode}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#64748B]">
                          Home / Team A
                        </div>
                        <div className="text-sm font-bold text-[#1E293B] truncate group-hover:text-[#184285]">
                          {teamA.name}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setLineupSide('A');
                          setScreen('lineup');
                        }}
                        className="min-h-[32px] px-2.5 text-[11px] font-bold text-[#184285] bg-[#EFF6FF] border border-[#0095D9]/35 rounded-lg hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                      >
                        {teamA.players.length} Players
                      </button>
                      <button
                        type="button"
                        aria-label="Choose Home Team"
                        onClick={() => setPickerSide('A')}
                        className="w-8 h-9 flex items-center justify-center text-[#94A3B8] hover:text-[#184285] cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Center Swap Divider Strip */}
                  <div className="px-4 py-1.5 bg-[#F8FAFC] flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Tap a team to pick saved squad or create new
                    </span>
                    <button
                      type="button"
                      onClick={handleSwapTeams}
                      aria-label="Swap Home and Away teams"
                      className="min-h-[28px] px-2.5 text-[11px] font-semibold text-[#475569] bg-white border border-[#E2E8F0] rounded-md hover:border-[#0095D9] hover:text-[#184285] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpDown className="w-3 h-3" />
                      Swap
                    </button>
                  </div>

                  {/* Away / Team B Row */}
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPickerSide('B')}
                      className="flex-1 flex items-center gap-3 text-left min-w-0 cursor-pointer group"
                    >
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-extrabold text-white shrink-0 shadow-xs"
                        style={{ backgroundColor: teamB.color || '#0095D9' }}
                      >
                        {teamB.shortCode}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#64748B]">
                          Away / Team B
                        </div>
                        <div className="text-sm font-bold text-[#1E293B] truncate group-hover:text-[#184285]">
                          {teamB.name}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setLineupSide('B');
                          setScreen('lineup');
                        }}
                        className="min-h-[32px] px-2.5 text-[11px] font-bold text-[#184285] bg-[#EFF6FF] border border-[#0095D9]/35 rounded-lg hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                      >
                        {teamB.players.length} Players
                      </button>
                      <button
                        type="button"
                        aria-label="Choose Away Team"
                        onClick={() => setPickerSide('B')}
                        className="w-8 h-9 flex items-center justify-center text-[#94A3B8] hover:text-[#184285] cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* MATCH INFO Section */}
              <section className="flex flex-col gap-1.5">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                  Match Info
                </h2>
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0] shadow-xs">
                  <label className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                      Venue / Ground
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. Sahir Sports Ground"
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      className="h-9 flex-1 max-w-[230px] px-3 text-sm text-right bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                    />
                  </label>

                  <label className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                      Date &amp; Time
                    </span>
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="h-9 max-w-[230px] px-2.5 text-xs font-mono tabular-nums bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                    />
                  </label>

                  <label className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                      Scorer Name
                    </span>
                    <input
                      type="text"
                      placeholder="Optional"
                      value={scorerName}
                      onChange={(e) => setScorerName(e.target.value)}
                      className="h-9 flex-1 max-w-[230px] px-3 text-sm text-right bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                    />
                  </label>
                </div>
              </section>
            </div>

            {/* Right Column: MATCH FORMAT & RULES */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              <section className="flex flex-col gap-1.5">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                  Match Format
                </h2>
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0] shadow-xs">
                  {/* Segmented Format Pill Selector */}
                  <div className="p-3.5">
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#ECEFF3] rounded-xl">
                      {(
                        [
                          ['T20', 'T20'],
                          ['ODI', 'ODI'],
                          ['CUSTOM', 'Custom'],
                        ] as [MatchFormat, string][]
                      ).map(([f, lbl]) => {
                        const active = format === f;
                        return (
                          <button
                            key={f}
                            type="button"
                            onClick={() => handleFormatPick(f)}
                            className={`min-h-[40px] text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#184285] text-white shadow-xs'
                                : 'text-[#475569] hover:text-[#1E293B]'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Overs per innings */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        Overs per innings
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {format === 'CUSTOM'
                          ? 'Custom match overs'
                          : `Standard ${format} (${FORMAT_TEMPLATES[format].totalOvers} ov)`}
                      </div>
                    </div>
                    <StepperRowControl
                      value={totalOvers}
                      min={1}
                      max={100}
                      label="Overs per innings"
                      onChange={(nextOv) => {
                        setFormat('CUSTOM');
                        setTotalOvers(nextOv);
                        setMaxOversPerBowler(suggestMaxOversPerBowler(nextOv));
                      }}
                    />
                  </div>

                  {/* Max overs per bowler */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        Max overs per bowler
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Per-innings quota cap per bowler
                      </div>
                    </div>
                    <StepperRowControl
                      value={maxOversPerBowler}
                      min={1}
                      max={totalOvers}
                      label="Max overs per bowler"
                      onChange={setMaxOversPerBowler}
                    />
                  </div>

                  {/* Players per side */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        Players per side
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        11 standard, or 6–8 for box &amp; club cricket
                      </div>
                    </div>
                    <StepperRowControl
                      value={playersPerSide}
                      min={5}
                      max={15}
                      label="Players per side"
                      onChange={handlePlayersPerSideChange}
                    />
                  </div>

                  {/* Super over */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        Super over
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Offer Super Over tie-breaker if scores finish level
                      </div>
                    </div>
                    <SwitchToggle
                      checked={rules.superOverEnabled}
                      label="Super over"
                      onChange={(v) =>
                        setRules((r) => ({ ...r, superOverEnabled: v }))
                      }
                    />
                  </div>

                  {/* Wide value */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-[#1E293B]">
                      Wide value
                    </div>
                    <StepperRowControl
                      value={rules.wideValue}
                      min={1}
                      max={6}
                      label="Wide value"
                      onChange={(v) =>
                        setRules((r) => ({
                          ...r,
                          wideValue: v,
                          wideFinalOverValue: v,
                        }))
                      }
                    />
                  </div>

                  {/* No ball value */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-[#1E293B]">
                      No ball value
                    </div>
                    <StepperRowControl
                      value={rules.noballValue}
                      min={1}
                      max={6}
                      label="No ball value"
                      onChange={(v) =>
                        setRules((r) => ({
                          ...r,
                          noballValue: v,
                          noballFinalOverValue: v,
                        }))
                      }
                    />
                  </div>

                  {/* Re-bowl NBs */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        Re-bowl NBs
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        No-balls do not consume a legal ball in the over
                      </div>
                    </div>
                    <SwitchToggle
                      checked={rules.rebowlNoballs}
                      label="Re-bowl NBs"
                      onChange={(v) =>
                        setRules((r) => ({ ...r, rebowlNoballs: v }))
                      }
                    />
                  </div>

                  {/* Re-bowl WDs */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        Re-bowl WDs
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Wides do not consume a legal ball in the over
                      </div>
                    </div>
                    <SwitchToggle
                      checked={rules.rebowlWides}
                      label="Re-bowl WDs"
                      onChange={(v) =>
                        setRules((r) => ({ ...r, rebowlWides: v }))
                      }
                    />
                  </div>
                </div>
              </section>

              <button
                type="button"
                onClick={() => {
                  setLineupSide('A');
                  setShowManageSquad(false);
                  setScreen('lineup');
                }}
                className="w-full h-12 rounded-xl bg-[#184285] hover:bg-[#256BB2] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                Next: Playing XI Lineup
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ==================== SCREEN 2: PLAYING XI LINEUP & ROLES ==================== */}
        {screen === 'lineup' && (
          <div className="max-w-3xl mx-auto flex flex-col gap-4">
            {/* Team A / Team B Switcher */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-1.5 grid grid-cols-2 gap-1.5 shadow-xs">
              {(
                [
                  ['A', teamA],
                  ['B', teamB],
                ] as ['A' | 'B', Team][]
              ).map(([sideKey, t]) => {
                const active = lineupSide === sideKey;
                return (
                  <button
                    key={sideKey}
                    type="button"
                    onClick={() => {
                      setLineupSide(sideKey);
                      setActionSheetPlayer(null);
                      setShowManageSquad(false);
                    }}
                    className={`min-h-[42px] px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#184285] text-white shadow-xs'
                        : 'bg-transparent text-[#475569] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-mono font-extrabold text-white shrink-0"
                      style={{ backgroundColor: t.color || '#184285' }}
                    >
                      {t.shortCode.slice(0, 3)}
                    </span>
                    <span className="truncate">{t.name}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        active ? 'text-[#9BD2E9]' : 'text-[#64748B]'
                      }`}
                    >
                      ({t.players.length})
                    </span>
                  </button>
                );
              })}
            </div>

            {savedNotice && (
              <div className="px-4 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl">
                {savedNotice}
              </div>
            )}

            {/* Batting Order List */}
            <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs">
              <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Playing XI · Batting Order ({activeLineupTeam.players.length})
                </span>
                <span className="text-[11px] text-[#64748B]">
                  Drag = to reorder · ⋮ for C / WK
                </span>
              </div>

              <div className="divide-y divide-[#E2E8F0]">
                {activeLineupTeam.players.map((p, idx) => {
                  const isCap =
                    activeLineupTeam.captainId === p.id || Boolean(p.isCaptain);
                  const isWk =
                    activeLineupTeam.wicketkeeperId === p.id ||
                    Boolean(p.isWicketkeeper);
                  const isDragging = dragIdx === idx;
                  return (
                    <div
                      key={p.id}
                      ref={(el) => {
                        rowRefs.current[idx] = el;
                      }}
                      className={`px-3.5 sm:px-4 min-h-[54px] py-2 flex items-center justify-between gap-2 transition-colors select-none ${
                        isDragging
                          ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#0095D9] z-10'
                          : 'bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {/* Left: Order # + Player Name */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-5 text-right font-mono tabular-nums text-xs font-semibold text-[#94A3B8] shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#1E293B] truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[#64748B] capitalize">
                            {p.role.replace('_', ' ')}
                          </div>
                        </div>
                      </div>

                      {/* Right: Role Tags + ⋮ Menu + = Drag Handle */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCap && (
                          <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded bg-[#184285]/10 text-[#184285]">
                            C
                          </span>
                        )}
                        {isWk && (
                          <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded bg-[#0095D9]/15 text-[#0077B6]">
                            WK
                          </span>
                        )}
                        {p.isSubstitute && (
                          <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded bg-slate-100 text-slate-600">
                            SUB
                          </span>
                        )}

                        <button
                          type="button"
                          aria-label={`Actions for ${p.name}`}
                          onClick={() => openPlayerActionSheet(p)}
                          className="w-10 h-10 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#184285] hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          aria-label={`Drag ${p.name} to reorder`}
                          onPointerDown={(e) => handleHandlePointerDown(idx, e)}
                          onPointerMove={handleHandlePointerMove}
                          onPointerUp={handleHandlePointerUp}
                          onPointerCancel={handleHandlePointerUp}
                          className="w-10 h-10 flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#184285] hover:bg-[#F1F5F9] cursor-grab active:cursor-grabbing touch-none"
                        >
                          <Equal className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer: + Add / Manage Squad */}
              <button
                type="button"
                onClick={() => setShowManageSquad((v) => !v)}
                className="w-full px-4 py-3.5 bg-[#F8FAFC] hover:bg-[#EFF6FF] border-t border-[#E2E8F0] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-sm font-bold text-[#184285]">
                  <UserPlus className="w-4 h-4 text-[#0095D9]" />
                  Add / Manage Squad
                  {(activeLineupTeam.substitutes?.length ?? 0) > 0 && (
                    <span className="text-xs font-mono font-semibold text-[#64748B]">
                      ({activeLineupTeam.substitutes?.length} on bench)
                    </span>
                  )}
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#64748B] transition-transform ${
                    showManageSquad ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {showManageSquad && (
                <div className="p-4 border-t border-[#E2E8F0] bg-white flex flex-col gap-4">
                  {/* Bench Players */}
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-2">
                      Bench / Reserves ({activeLineupTeam.substitutes?.length ?? 0})
                    </div>
                    {(activeLineupTeam.substitutes ?? []).length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No players currently on the bench. Remove an active player via ⋮ or add a new player below.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden">
                        {(activeLineupTeam.substitutes ?? []).map((sub) => (
                          <div
                            key={sub.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#F8FAFC]"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#1E293B] truncate">
                                {sub.name}
                              </div>
                              <div className="text-[11px] text-[#64748B] capitalize">
                                {sub.role.replace('_', ' ')} · SUB
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => promoteBenchPlayer(sub.id)}
                              className="min-h-[34px] px-3 text-xs font-bold text-[#184285] bg-white border border-[#0095D9]/45 rounded-lg hover:bg-[#EFF6FF] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Add to XI
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick-Add New Player */}
                  <div className="flex flex-col gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Quick-Add Player to {activeLineupTeam.shortCode} XI
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Player full name..."
                        value={newPlayerName}
                        onChange={(e) => setNewPlayerName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addQuickSquadPlayer();
                          }
                        }}
                        className="h-10 flex-1 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                      />
                      <select
                        aria-label="New Player Role"
                        value={newPlayerRole}
                        onChange={(e) =>
                          setNewPlayerRole(e.target.value as Player['role'])
                        }
                        className="h-10 px-2.5 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                      >
                        <option value="batter">Batter</option>
                        <option value="all_rounder">All-Rounder</option>
                        <option value="keeper">Keeper</option>
                        <option value="bowler">Bowler</option>
                      </select>
                      <button
                        type="button"
                        disabled={!newPlayerName.trim()}
                        onClick={addQuickSquadPlayer}
                        className="min-h-[40px] px-4 text-xs font-bold bg-[#184285] text-white rounded-lg hover:bg-[#256BB2] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        + Add Player
                      </button>
                    </div>
                  </div>

                  {/* Save to Library */}
                  <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#64748B]">
                      Save updated XI &amp; roles to team library
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSaveTeamToLibrary(activeLineupTeam)}
                      className="min-h-[34px] px-3 text-xs font-bold text-[#184285] bg-[#EFF6FF] border border-[#0095D9]/35 rounded-lg hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Squad
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Bottom Proceed CTA */}
            <div className="flex items-center justify-between gap-3 pt-1">
              {lineupSide === 'A' ? (
                <button
                  type="button"
                  onClick={() => {
                    setLineupSide('B');
                    setShowManageSquad(false);
                  }}
                  className="flex-1 h-12 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#0095D9] text-[#184285] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  Review {teamB.name} XI
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setLineupSide('A');
                    setShowManageSquad(false);
                  }}
                  className="h-12 px-5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#0095D9] text-[#475569] font-semibold text-sm cursor-pointer"
                >
                  Review {teamA.shortCode}
                </button>
              )}
              <button
                type="button"
                onClick={() => setScreen('toss')}
                className="flex-1 h-12 rounded-xl bg-[#184285] hover:bg-[#256BB2] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                Done · Toss &amp; Openers
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ==================== SCREEN 3: COIN TOSS & OPENING SELECTION ==================== */}
        {screen === 'toss' && (
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left / Top: TOSS Section */}
            <section className="lg:col-span-6 flex flex-col gap-1.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                Toss
              </h2>
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0] shadow-xs">
                {/* Interactive Coin Flip Widget */}
                <div className="p-5 flex flex-col items-center gap-3.5 bg-[#F8FAFC]">
                  <div
                    className="w-24 h-24 rounded-full border-4 border-[#0095D9] bg-gradient-to-br from-[#184285] via-[#256BB2] to-[#0095D9] flex items-center justify-center shadow-lg transition-transform duration-500"
                    style={{ transform: `rotateY(${flipRotation}deg)` }}
                  >
                    <div className="text-center text-white">
                      <Coins className="w-6 h-6 text-[#9BD2E9] mx-auto" />
                      <div className="font-mono text-xs font-extrabold tracking-wider mt-1">
                        {isFlipping ? '...' : coinFace ?? 'TOSS'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={triggerCoinFlip}
                      disabled={isFlipping}
                      className="min-h-[42px] px-5 text-sm font-bold bg-[#184285] hover:bg-[#256BB2] text-white rounded-xl disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isFlipping ? 'Flipping...' : 'Flip Coin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCoinFace('HEADS');
                        setTossWinnerId(teamA.id);
                      }}
                      className={`min-h-[42px] px-3 text-xs font-bold rounded-xl border cursor-pointer whitespace-nowrap ${
                        coinFace === 'HEADS'
                          ? 'bg-[#0095D9] text-white border-[#0095D9]'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                      }`}
                    >
                      Heads ({teamA.shortCode})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCoinFace('TAILS');
                        setTossWinnerId(teamB.id);
                      }}
                      className={`min-h-[42px] px-3 text-xs font-bold rounded-xl border cursor-pointer whitespace-nowrap ${
                        coinFace === 'TAILS'
                          ? 'bg-[#0095D9] text-white border-[#0095D9]'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                      }`}
                    >
                      Tails ({teamB.shortCode})
                    </button>
                  </div>
                </div>

                {/* Toss Won By */}
                <div className="px-4 py-3.5 flex flex-col gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Toss Won By
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {[teamA, teamB].map((t) => {
                      const active = effectiveTossWinnerId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTossWinnerId(t.id)}
                          className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                            active
                              ? 'bg-[#184285] text-white border-[#184285] shadow-xs'
                              : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                          }`}
                        >
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center font-mono text-[10px] font-extrabold text-white shrink-0"
                            style={{ backgroundColor: t.color || '#0095D9' }}
                          >
                            {t.shortCode.slice(0, 3)}
                          </span>
                          <span className="text-xs sm:text-sm font-bold truncate">
                            {t.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Elected To */}
                <div className="px-4 py-3.5 flex flex-col gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Elected To
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['bat', 'Bat'],
                        ['bowl', 'Bowl'],
                      ] as const
                    ).map(([dec, lbl]) => {
                      const active = tossDecision === dec;
                      return (
                        <button
                          key={dec}
                          type="button"
                          onClick={() => setTossDecision(dec)}
                          className={`min-h-[44px] px-4 rounded-xl border text-sm font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0095D9] text-white border-[#0095D9] shadow-xs'
                              : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#0095D9]'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Toss Summary Line */}
                <div className="px-4 py-3 bg-[#EFF6FF] text-xs font-medium text-[#1E293B]">
                  <strong className="text-[#184285]">{tossWinnerTeam.name}</strong> won the toss
                  and elected to{' '}
                  <strong className="text-[#184285]">{tossDecision}</strong> first.{' '}
                  <span className="text-[#64748B]">
                    ({battingFirstTeam.shortCode} batting 1st)
                  </span>
                </div>
              </div>
            </section>

            {/* Right / Bottom: OPENING LINEUP */}
            <section className="lg:col-span-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                  Opening Lineup
                </h2>
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0] shadow-xs">
                  {/* Batting & Bowling Header Strip */}
                  <div className="px-4 py-2.5 bg-[#ECEFF3] flex items-center justify-between text-xs font-semibold text-[#475569]">
                    <span>
                      Batting: <strong className="text-[#184285]">{battingFirstTeam.name}</strong>
                    </span>
                    <span>
                      Bowling: <strong className="text-[#1E293B]">{bowlingFirstTeam.name}</strong>
                    </span>
                  </div>

                  {/* 1. Striker (*) */}
                  <label className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1E293B]">
                        Striker <span className="text-[#0095D9]">*</span>
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Facing Ball 0.1 ({battingFirstTeam.shortCode})
                      </div>
                    </div>
                    <select
                      aria-label="Opening Striker"
                      value={effectiveStrikerId}
                      onChange={(e) => setStrikerId(e.target.value)}
                      className="h-10 min-w-0 max-w-[55%] sm:max-w-[220px] px-3 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                    >
                      {battingFirstTeam.players.map((p, i) => (
                        <option
                          key={p.id}
                          value={p.id}
                          disabled={p.id === effectiveNonStrikerId}
                        >
                          {i + 1}. {p.name}
                          {getPlayerRoleTags(battingFirstTeam, p.id)}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* 2. Non-Striker */}
                  <label className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1E293B]">
                        Non-Striker
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Bowler&apos;s end ({battingFirstTeam.shortCode})
                      </div>
                    </div>
                    <select
                      aria-label="Opening Non-Striker"
                      value={effectiveNonStrikerId}
                      onChange={(e) => setNonStrikerId(e.target.value)}
                      className="h-10 min-w-0 max-w-[55%] sm:max-w-[220px] px-3 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                    >
                      {battingFirstTeam.players.map((p, i) => (
                        <option
                          key={p.id}
                          value={p.id}
                          disabled={p.id === effectiveStrikerId}
                        >
                          {i + 1}. {p.name}
                          {getPlayerRoleTags(battingFirstTeam, p.id)}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* 3. Opening Bowler */}
                  <label className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1E293B]">
                        Opening Bowler
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Over 1 ({bowlingFirstTeam.shortCode})
                      </div>
                    </div>
                    <select
                      aria-label="Opening Bowler"
                      value={effectiveBowlerId}
                      onChange={(e) => setOpeningBowlerId(e.target.value)}
                      className="h-10 min-w-0 max-w-[55%] sm:max-w-[220px] px-3 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                    >
                      {bowlingFirstTeam.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {getPlayerRoleTags(bowlingFirstTeam, p.id)} ({p.role.replace('_', ' ')})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Match Summary Card */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs shadow-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[#1E293B] truncate">
                    {teamA.name} vs {teamB.name}
                  </div>
                  <div className="text-[#64748B] truncate mt-0.5">
                    {format} · {totalOvers} ov · {playersPerSide} per side · {venue || 'Main Ground'}
                  </div>
                </div>
                <Users className="w-4 h-4 text-[#0095D9] shrink-0" />
              </div>

              {/* Start Match Primary CTA */}
              <button
                type="button"
                disabled={!canStartMatch}
                onClick={handleLaunchMatch}
                className="w-full h-12 rounded-xl bg-[#184285] hover:bg-[#256BB2] disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Check className="w-4 h-4 text-[#9BD2E9]" />
                Start Match &amp; Open Scoresheet
              </button>
            </section>
          </div>
        )}
      </main>

      {/* Team Picker Modal (Screen 1) */}
      {pickerSide && (
        <TeamPickerModal
          side={pickerSide}
          currentTeam={pickerSide === 'A' ? teamA : teamB}
          otherTeam={pickerSide === 'A' ? teamB : teamA}
          savedTeams={savedTeams}
          playersPerSide={playersPerSide}
          onClose={() => setPickerSide(null)}
          onSelectTeam={(chosen, shouldSave) =>
            handlePickerSelect(pickerSide, chosen, shouldSave)
          }
        />
      )}

      {/* Player Quick-Action Sheet (Screen 2 ⋮ Menu) */}
      {actionSheetPlayer && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Actions for ${actionSheetPlayer.name}`}
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl max-h-[88dvh] flex flex-col min-h-0 overflow-hidden border border-[#E2E8F0] bg-[#F4F6F9] text-[#1E293B] shadow-2xl">
            <div className="shrink-0 px-4 py-3 bg-[#184285] text-white flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold truncate">
                  {actionSheetPlayer.name}
                </h3>
                <p className="text-[11px] text-[#9BD2E9]">
                  {activeLineupTeam.name} · Playing XI
                </p>
              </div>
              <button
                type="button"
                aria-label="Close player actions"
                onClick={() => setActionSheetPlayer(null)}
                className="w-9 h-9 flex items-center justify-center text-white/85 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll flex flex-col gap-3">
              {/* Role Assignment Buttons */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setCaptainOnTeam(actionSheetPlayer.id);
                    setActionSheetPlayer(null);
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center justify-between cursor-pointer"
                >
                  <span>Set as Captain (C)</span>
                  {activeLineupTeam.captainId === actionSheetPlayer.id && (
                    <span className="text-xs font-mono font-bold text-[#184285]">
                      Active ✓
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWicketkeeperOnTeam(actionSheetPlayer.id);
                    setActionSheetPlayer(null);
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center justify-between cursor-pointer"
                >
                  <span>Set as Wicketkeeper (WK)</span>
                  {activeLineupTeam.wicketkeeperId === actionSheetPlayer.id && (
                    <span className="text-xs font-mono font-bold text-[#0095D9]">
                      Active ✓
                    </span>
                  )}
                </button>
              </div>

              {/* Edit Player Name & Role */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col gap-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Edit Player Name &amp; Role
                </div>
                <input
                  type="text"
                  value={editNameInput}
                  onChange={(e) => setEditNameInput(e.target.value)}
                  className="h-10 px-3 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                />
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Player Role"
                    value={editRoleInput}
                    onChange={(e) =>
                      setEditRoleInput(e.target.value as Player['role'])
                    }
                    className="h-10 flex-1 px-2.5 text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    <option value="batter">Batter</option>
                    <option value="all_rounder">All-Rounder</option>
                    <option value="keeper">Keeper</option>
                    <option value="bowler">Bowler</option>
                  </select>
                  <button
                    type="button"
                    disabled={!editNameInput.trim()}
                    onClick={savePlayerEdits}
                    className="h-10 px-4 text-xs font-bold bg-[#184285] hover:bg-[#256BB2] text-white rounded-lg disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Save Changes
                  </button>
                </div>
              </div>

              {/* Remove from Playing XI */}
              <button
                type="button"
                disabled={activeLineupTeam.players.length <= 2}
                onClick={() => {
                  removePlayerFromXI(actionSheetPlayer.id);
                  setActionSheetPlayer(null);
                }}
                className="w-full h-11 rounded-xl bg-white border border-[#FECACA] text-[#DC2626] hover:bg-red-50 disabled:opacity-40 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Remove from Playing XI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
