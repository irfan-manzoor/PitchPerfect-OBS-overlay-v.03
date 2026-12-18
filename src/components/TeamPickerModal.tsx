import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { Player, Team } from '../engine/types';

const TEAM_COLOR_SWATCHES = [
  '#184285',
  '#0095D9',
  '#256BB2',
  '#10B981',
  '#E14B5A',
  '#D97706',
  '#6366F1',
  '#334155',
];

function makeShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Player';
  return `${parts[0][0].toUpperCase()}. ${parts.slice(1).join(' ')}`;
}

function suggestCode(name: string, fallback: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!cleaned) return fallback;
  const words = cleaned.split(/\s+/);
  if (words.length >= 3) {
    return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  }
  if (words.length === 2) {
    return (words[0].slice(0, 2) + words[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 3).toUpperCase();
}

function parsePastedPlayers(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((line) =>
      line
        .replace(/^\s*(?:\d+[.):\-\s]+|[-*•]\s+)/, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean);
}

export function cloneTeamWithNewIds(source: Team, suffix?: string): Team {
  const stamp = Date.now().toString(36).slice(-4);
  const newTeamId = `team_${source.shortCode.toLowerCase()}_${stamp}`;
  const idMap = new Map<string, string>();
  const players: Player[] = source.players.map((p, idx) => {
    const nid = `${newTeamId}_p${idx + 1}`;
    idMap.set(p.id, nid);
    return { ...p, id: nid, isSubstitute: false };
  });
  const substitutes: Player[] = (source.substitutes ?? []).map((s, idx) => ({
    ...s,
    id: `${newTeamId}_s${idx + 1}`,
    isSubstitute: true,
  }));
  return {
    ...source,
    id: newTeamId,
    name: suffix ? `${source.name} ${suffix}` : source.name,
    captainId: source.captainId ? idMap.get(source.captainId) ?? players[0]?.id : players[0]?.id,
    wicketkeeperId: source.wicketkeeperId
      ? idMap.get(source.wicketkeeperId) ?? players[players.length - 1]?.id
      : players[players.length - 1]?.id,
    players,
    substitutes,
  };
}

interface TeamPickerModalProps {
  side: 'A' | 'B';
  currentTeam: Team;
  otherTeam: Team;
  savedTeams: Team[];
  playersPerSide: number;
  onClose: () => void;
  onSelectTeam: (team: Team, saveToLibrary?: boolean) => void;
}

export const TeamPickerModal: React.FC<TeamPickerModalProps> = ({
  side,
  currentTeam,
  otherTeam,
  savedTeams,
  playersPerSide,
  onClose,
  onSelectTeam,
}) => {
  const [tab, setTab] = useState<'saved' | 'create'>(
    savedTeams.length > 0 ? 'saved' : 'create'
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Clone form state
  const [teamName, setTeamName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [codeEditedManually, setCodeEditedManually] = useState(false);
  const [badgeColor, setBadgeColor] = useState(
    side === 'A' ? '#184285' : '#0095D9'
  );
  const [pastedRoster, setPastedRoster] = useState('');
  const [saveToLibrary, setSaveToLibrary] = useState(true);

  const filteredSaved = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return savedTeams;
    return savedTeams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.shortCode.toLowerCase().includes(q)
    );
  }, [savedTeams, searchQuery]);

  const parsedNames = useMemo(() => parsePastedPlayers(pastedRoster), [pastedRoster]);

  const startCloneIntoCreate = (source: Team) => {
    const baseName = `${source.name} Copy`;
    setTeamName(baseName);
    setShortCode(source.shortCode.slice(0, 3).toUpperCase());
    setCodeEditedManually(true);
    setBadgeColor(source.color || (side === 'A' ? '#184285' : '#0095D9'));
    setPastedRoster(source.players.map((p) => p.name).join('\n'));
    setTab('create');
  };

  const handleSelectSaved = (t: Team) => {
    const cloned: Team = {
      ...t,
      players: t.players.map((p) => ({ ...p })),
      substitutes: (t.substitutes ?? []).map((s) => ({ ...s })),
    };
    if (cloned.id === otherTeam.id) {
      onSelectTeam(cloneTeamWithNewIds(cloned, side));
    } else {
      onSelectTeam(cloned);
    }
    onClose();
  };

  const handleCreateSubmit = () => {
    const finalName = teamName.trim() || (side === 'A' ? 'Home XI' : 'Visitors XI');
    const finalCode = (
      shortCode.trim() || suggestCode(finalName, side === 'A' ? 'HOM' : 'VIS')
    )
      .toUpperCase()
      .slice(0, 4);
    const uid = `${finalCode.toLowerCase()}_${Date.now().toString(36).slice(-4)}`;

    const targetSize = Math.max(2, playersPerSide);
    const allNames = [...parsedNames];
    while (allNames.length < targetSize) {
      allNames.push(`${finalName} ${allNames.length + 1}`);
    }

    const xiNames = allNames.slice(0, targetSize);
    const benchNames = allNames.slice(targetSize);

    const players: Player[] = xiNames.map((name, i) => {
      const role: Player['role'] =
        i === 4 || (targetSize < 5 && i === targetSize - 1)
          ? 'keeper'
          : i < Math.ceil(targetSize * 0.4)
            ? 'batter'
            : i < Math.ceil(targetSize * 0.65)
              ? 'all_rounder'
              : 'bowler';
      return {
        id: `${uid}_p${i + 1}`,
        name,
        shortName: makeShortName(name),
        role,
        battingStyle: 'RHB',
        bowlingStyle: role === 'bowler' || role === 'all_rounder' ? 'RM' : undefined,
        isCaptain: i === 0,
        isWicketkeeper: i === Math.min(4, targetSize - 1),
      };
    });

    const substitutes: Player[] = benchNames.map((name, i) => ({
      id: `${uid}_s${i + 1}`,
      name,
      shortName: makeShortName(name),
      role: 'all_rounder',
      battingStyle: 'RHB',
      bowlingStyle: 'RM',
      isSubstitute: true,
    }));

    const created: Team = {
      id: `team_${uid}`,
      name: finalName,
      shortCode: finalCode,
      color: badgeColor,
      captainId: players[0]?.id,
      wicketkeeperId: players[Math.min(4, players.length - 1)]?.id ?? players[0]?.id,
      players,
      substitutes,
    };

    onSelectTeam(created, saveToLibrary);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Select Team ${side}`}
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#F4F6F9] text-[#1E293B] flex flex-col max-h-[88dvh] min-h-0 shadow-2xl">
        {/* Royal-Blue Header */}
        <header className="bg-[#184285] text-white px-4 sm:px-5 h-14 shrink-0 flex items-center justify-between border-b border-[#0095D9]/40">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-2 text-sm font-semibold text-white/90 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
          <div className="text-center">
            <h2 className="font-display text-base font-bold text-white">
              {side === 'A' ? 'Home / Team A' : 'Away / Team B'}
            </h2>
            <p className="text-[11px] text-[#9BD2E9] leading-none mt-0.5">
              Select, Clone, or Create Squad
            </p>
          </div>
          {tab === 'create' ? (
            <button
              type="button"
              onClick={handleCreateSubmit}
              className="min-h-[36px] px-3.5 py-1.5 text-sm font-bold text-[#184285] bg-white hover:bg-[#EFF6FF] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Create
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTab('create')}
              className="min-h-[36px] px-3 py-1.5 text-xs font-bold text-[#070E1A] bg-[#9BD2E9] hover:bg-white rounded-lg cursor-pointer whitespace-nowrap"
            >
              + New Team
            </button>
          )}
        </header>

        {/* Mode Tabs */}
        <div className="px-4 py-2.5 bg-white border-b border-[#E2E8F0] shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECEFF3] rounded-xl">
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`min-h-[38px] text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'saved'
                  ? 'bg-[#184285] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#1E293B]'
              }`}
            >
              Saved Teams ({savedTeams.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`min-h-[38px] text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'create'
                  ? 'bg-[#184285] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#1E293B]'
              }`}
            >
              Create / Clone Team
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] flex flex-col gap-3.5">
          {tab === 'saved' ? (
            <>
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search saved teams by name or 3-letter code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-11 pl-10 pr-3.5 text-sm bg-white border border-[#E2E8F0] rounded-xl text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                />
              </div>

              {/* Quick Clone Current Team */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="px-4 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Current Selection
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-extrabold text-white shrink-0"
                      style={{ backgroundColor: currentTeam.color || '#184285' }}
                    >
                      {currentTeam.shortCode}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1E293B] truncate">
                        {currentTeam.name}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {currentTeam.players.length} Players
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => startCloneIntoCreate(currentTeam)}
                    className="min-h-[36px] px-3 text-xs font-bold text-[#184285] bg-[#EFF6FF] border border-[#0095D9]/35 rounded-lg hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Clone
                  </button>
                </div>
              </div>

              {/* Saved Teams List */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <div className="px-4 py-2 bg-[#ECEFF3] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Team Library
                </div>
                {filteredSaved.length === 0 ? (
                  <div className="px-4 py-8 text-center flex flex-col items-center gap-3">
                    <Users className="w-8 h-8 text-[#94A3B8]" />
                    <div className="text-xs text-[#64748B] max-w-xs">
                      {savedTeams.length === 0
                        ? 'No saved teams in your library yet. Create a custom team to save it for instant reuse.'
                        : 'No saved teams matched your search.'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('create')}
                      className="min-h-[40px] px-4 text-xs font-bold bg-[#184285] text-white rounded-xl hover:bg-[#256BB2] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Create New Team
                    </button>
                  </div>
                ) : (
                  filteredSaved.map((t) => {
                    const isSelected = t.id === currentTeam.id;
                    return (
                      <div
                        key={t.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-[#F8FAFC] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSaved(t)}
                          className="flex-1 flex items-center gap-3 text-left min-w-0 py-1 cursor-pointer"
                        >
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-extrabold text-white shrink-0"
                            style={{ backgroundColor: t.color || '#184285' }}
                          >
                            {t.shortCode}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#1E293B] truncate flex items-center gap-1.5">
                              <span>{t.name}</span>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-[#0095D9] shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#64748B]">
                              {t.shortCode} · {t.players.length} Players
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startCloneIntoCreate(t)}
                            title={`Clone ${t.name}`}
                            className="min-h-[36px] px-2.5 text-[11px] font-semibold text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg hover:border-[#0095D9] hover:text-[#184285] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Clone
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectSaved(t)}
                            aria-label={`Select ${t.name}`}
                            className="min-h-[36px] w-8 flex items-center justify-center text-[#94A3B8] hover:text-[#184285] cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* Create New Team Form */
            <div className="flex flex-col gap-3.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <div className="px-4 py-2 bg-[#ECEFF3] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Team Details
                </div>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                    Team Name
                  </span>
                  <input
                    type="text"
                    placeholder={side === 'A' ? 'e.g. Essex' : 'e.g. Somerset'}
                    value={teamName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTeamName(val);
                      if (!codeEditedManually) {
                        setShortCode(suggestCode(val, ''));
                      }
                    }}
                    className="h-9 flex-1 min-w-0 max-w-[58%] sm:max-w-[230px] px-3 text-sm text-right font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                  />
                </label>

                <label className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                    Short Code
                  </span>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder={side === 'A' ? 'ESS' : 'SOM'}
                    value={shortCode}
                    onChange={(e) => {
                      setShortCode(e.target.value.toUpperCase());
                      setCodeEditedManually(true);
                    }}
                    className="h-9 w-24 px-3 font-mono text-sm font-bold uppercase text-center bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#184285] focus:outline-none focus:border-[#0095D9]"
                  />
                </label>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                    Badge Color
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {TEAM_COLOR_SWATCHES.map((col) => {
                      const active = badgeColor === col;
                      return (
                        <button
                          key={col}
                          type="button"
                          aria-label={`Color ${col}`}
                          onClick={() => setBadgeColor(col)}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                            active ? 'ring-2 ring-offset-2 ring-[#184285] scale-110' : ''
                          }`}
                          style={{ backgroundColor: col }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Quick Paste / Add Player List */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="px-4 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Quick Paste / Add Players
                  </span>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-[#184285]">
                    {parsedNames.length} entered · Target {playersPerSide} XI
                  </span>
                </div>
                <div className="p-3.5 flex flex-col gap-2.5">
                  <textarea
                    rows={5}
                    placeholder={`Paste or type player names (one per line or comma-separated):\n1. Alastair Cook\n2. Nick Browne\n3. Tom Westley\n...`}
                    value={pastedRoster}
                    onChange={(e) => setPastedRoster(e.target.value)}
                    className="w-full p-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B] focus:outline-none focus:border-[#0095D9] leading-relaxed"
                  />
                  <p className="text-[11px] text-[#64748B]">
                    {parsedNames.length < playersPerSide
                      ? `Remaining ${playersPerSide - parsedNames.length} slot${
                          playersPerSide - parsedNames.length === 1 ? '' : 's'
                        } will be auto-filled cleanly (editable anytime on Playing XI screen).`
                      : parsedNames.length > playersPerSide
                        ? `${playersPerSide} players placed in Playing XI and ${
                            parsedNames.length - playersPerSide
                          } on squad bench.`
                        : `Exact ${playersPerSide}-player Playing XI ready.`}
                  </p>
                </div>
              </div>

              {/* Save to Library Switch */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Save to Team Library
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Reuse this squad across future matches &amp; tournaments
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={saveToLibrary}
                  aria-label="Save to Team Library"
                  onClick={() => setSaveToLibrary((v) => !v)}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    saveToLibrary ? 'bg-[#0095D9]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                      saveToLibrary ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={handleCreateSubmit}
                className="w-full h-12 rounded-xl bg-[#184285] hover:bg-[#256BB2] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create &amp; Select Team
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
