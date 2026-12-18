import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  MoreVertical,
  Plus,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import { ComputedMatchState, Player, Team } from '../engine/types';

interface LineupEditorModalProps {
  match: ComputedMatchState;
  initialTeamId?: string;
  onClose: () => void;
  onSaveLineup: (params: {
    teamId: string;
    players: Player[];
    substitutes: Player[];
    captainId?: string;
    wicketkeeperId?: string;
  }) => void;
}

export const LineupEditorModal: React.FC<LineupEditorModalProps> = ({
  match,
  initialTeamId,
  onClose,
  onSaveLineup,
}) => {
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    initialTeamId ?? match.activeInnings.battingTeam.id
  );

  const teamAInit = match.config.teamA;
  const teamBInit = match.config.teamB;

  const [playersByTeam, setPlayersByTeam] = useState<Record<string, Player[]>>({
    [teamAInit.id]: teamAInit.players.map((p) => ({ ...p })),
    [teamBInit.id]: teamBInit.players.map((p) => ({ ...p })),
  });
  const [subsByTeam, setSubsByTeam] = useState<Record<string, Player[]>>({
    [teamAInit.id]: (teamAInit.substitutes ?? []).map((p) => ({ ...p })),
    [teamBInit.id]: (teamBInit.substitutes ?? []).map((p) => ({ ...p })),
  });
  const [captainByTeam, setCaptainByTeam] = useState<Record<string, string | undefined>>({
    [teamAInit.id]:
      teamAInit.captainId ?? teamAInit.players.find((p) => p.isCaptain)?.id,
    [teamBInit.id]:
      teamBInit.captainId ?? teamBInit.players.find((p) => p.isCaptain)?.id,
  });
  const [wkByTeam, setWkByTeam] = useState<Record<string, string | undefined>>({
    [teamAInit.id]:
      teamAInit.wicketkeeperId ??
      teamAInit.players.find((p) => p.isWicketkeeper || p.role === 'keeper')?.id,
    [teamBInit.id]:
      teamBInit.wicketkeeperId ??
      teamBInit.players.find((p) => p.isWicketkeeper || p.role === 'keeper')?.id,
  });

  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerRole, setNewPlayerRole] = useState<Player['role']>('batter');
  const [openMenuPlayerId, setOpenMenuPlayerId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const activeTeam: Team =
    selectedTeamId === teamAInit.id ? teamAInit : teamBInit;
  const players = playersByTeam[selectedTeamId] ?? [];
  const subs = subsByTeam[selectedTeamId] ?? [];
  const captainId = captainByTeam[selectedTeamId];
  const wkId = wkByTeam[selectedTeamId];

  // Track players who already participated in any innings so scorers know who is locked in play
  const activeParticipantIds = useMemo(() => {
    const ids = new Set<string>();
    match.inningsOrder.forEach((innNum) => {
      const inn = match.inningsMap[innNum];
      inn.batters.forEach((b) => {
        if (b.didBat) ids.add(b.playerId);
      });
      inn.bowlers.forEach((bw) => {
        if (bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0) ids.add(bw.playerId);
      });
    });
    return ids;
  }, [match]);

  const movePlayer = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= players.length) return;
    const next = [...players];
    const tmp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = tmp;
    setPlayersByTeam((prev) => ({ ...prev, [selectedTeamId]: next }));
  };

  const reorderPlayer = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= players.length ||
      toIdx >= players.length
    ) {
      return;
    }
    const next = [...players];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setPlayersByTeam((prev) => ({ ...prev, [selectedTeamId]: next }));
  };

  const promoteSub = (subId: string) => {
    const sub = subs.find((s) => s.id === subId);
    if (!sub) return;
    setSubsByTeam((prev) => ({
      ...prev,
      [selectedTeamId]: subs.filter((s) => s.id !== subId),
    }));
    setPlayersByTeam((prev) => ({
      ...prev,
      [selectedTeamId]: [...players, { ...sub, isSubstitute: false }],
    }));
  };

  const moveToBench = (playerId: string) => {
    if (players.length <= 2 || activeParticipantIds.has(playerId)) return;
    const p = players.find((x) => x.id === playerId);
    if (!p) return;
    setPlayersByTeam((prev) => ({
      ...prev,
      [selectedTeamId]: players.filter((x) => x.id !== playerId),
    }));
    setSubsByTeam((prev) => ({
      ...prev,
      [selectedTeamId]: [...subs, { ...p, isSubstitute: true }],
    }));
  };

  const addCustomPlayer = () => {
    const trimmed = newPlayerName.trim();
    if (!trimmed) return;
    const parts = trimmed.split(/\s+/);
    const shortName =
      parts.length > 1
        ? `${parts[0][0]}. ${parts.slice(1).join(' ')}`.slice(0, 14)
        : trimmed.slice(0, 14);
    const created: Player = {
      id: `${activeTeam.shortCode.toLowerCase()}_add_${Date.now().toString(36)}`,
      name: trimmed,
      shortName,
      role: newPlayerRole,
      battingStyle: 'RHB',
      bowlingStyle:
        newPlayerRole === 'bowler' || newPlayerRole === 'all_rounder'
          ? 'RM'
          : undefined,
      isSubstitute: false,
    };
    setPlayersByTeam((prev) => ({
      ...prev,
      [selectedTeamId]: [...players, created],
    }));
    setNewPlayerName('');
  };

  const handleSave = () => {
    [teamAInit.id, teamBInit.id].forEach((tid) => {
      onSaveLineup({
        teamId: tid,
        players: playersByTeam[tid] ?? [],
        substitutes: subsByTeam[tid] ?? [],
        captainId: captainByTeam[tid],
        wicketkeeperId: wkByTeam[tid],
      });
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Team Lineups"
    >
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#F4F6F9] text-[#1E293B] flex flex-col max-h-[88dvh] min-h-0 shadow-2xl">
        {/* Royal-Blue Header */}
        <header className="bg-[#184285] text-white px-4 sm:px-5 h-14 shrink-0 flex items-center justify-between border-b border-[#0095D9]/40">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-2 text-sm font-medium text-white/90 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <div className="text-center">
            <h2 className="font-display text-base font-bold text-white">
              Edit Lineups
            </h2>
            <p className="text-[11px] text-[#9BD2E9] leading-none mt-0.5">
              Drag = to reorder · Assign C / WK · Subs
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[36px] px-3.5 py-1.5 text-sm font-bold text-[#184285] bg-white hover:bg-[#EFF6FF] rounded-lg cursor-pointer"
          >
            Done
          </button>
        </header>

        {/* Team Switcher */}
        <div className="px-4 py-2.5 bg-white border-b border-[#E2E8F0] grid grid-cols-2 gap-2 shrink-0">
          {[teamAInit, teamBInit].map((t) => {
            const active = selectedTeamId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTeamId(t.id);
                  setOpenMenuPlayerId(null);
                }}
                className={`min-h-[40px] px-3 text-xs font-bold rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#184285] text-white border-[#184285]'
                    : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#0095D9]'
                }`}
              >
                {t.name} ({playersByTeam[t.id]?.length ?? 0})
              </button>
            );
          })}
        </div>

        {/* Lineup List */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] flex flex-col gap-3.5">
          <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] overflow-visible shadow-xs">
            <div className="px-3.5 py-2 bg-[#ECEFF3] rounded-t-xl flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              <span>Playing XI Order</span>
              <span>Role Badges &amp; Actions</span>
            </div>
            {players.map((p, idx) => {
              const isCap = captainId === p.id;
              const isWk = wkId === p.id;
              const lockedInPlay = activeParticipantIds.has(p.id);
              const menuOpen = openMenuPlayerId === p.id;
              const isDropTarget = dragOverIndex === idx && dragIndex !== idx;
              return (
                <div
                  key={p.id}
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(idx);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null) reorderPlayer(dragIndex, idx);
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`relative px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                    isDropTarget ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#0095D9]' : 'bg-white'
                  } ${dragIndex === idx ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      title="Drag to reorder"
                      className="w-6 h-8 flex items-center justify-center text-[#94A3B8] hover:text-[#184285] cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <span className="w-5 text-center font-mono tabular-nums text-xs font-bold text-[#64748B] shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#1E293B] flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{p.name}</span>
                        {isCap && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[#184285] text-white">
                            C
                          </span>
                        )}
                        {isWk && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[#0095D9] text-white">
                            WK
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#64748B] flex items-center gap-1.5">
                        <span className="capitalize">{p.role.replace('_', ' ')}</span>
                        {lockedInPlay && (
                          <span className="text-[#0095D9] font-semibold">· Active in match</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {/* Quick C / WK & Up/Down controls on wider screens */}
                    <button
                      type="button"
                      onClick={() =>
                        setCaptainByTeam((prev) => ({
                          ...prev,
                          [selectedTeamId]: p.id,
                        }))
                      }
                      title="Set Captain (C)"
                      className={`hidden sm:inline-flex items-center justify-center min-w-[32px] h-8 px-2 text-[11px] font-bold rounded-md border cursor-pointer ${
                        isCap
                          ? 'bg-[#184285] text-white border-[#184285]'
                          : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0] hover:border-[#184285]'
                      }`}
                    >
                      C
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setWkByTeam((prev) => ({
                          ...prev,
                          [selectedTeamId]: p.id,
                        }))
                      }
                      title="Set Wicketkeeper (WK)"
                      className={`hidden sm:inline-flex items-center justify-center min-w-[34px] h-8 px-2 text-[11px] font-bold rounded-md border cursor-pointer ${
                        isWk
                          ? 'bg-[#0095D9] text-white border-[#0095D9]'
                          : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0] hover:border-[#0095D9]'
                      }`}
                    >
                      WK
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${p.name} up`}
                      disabled={idx === 0}
                      onClick={() => movePlayer(idx, -1)}
                      className="w-8 h-8 flex items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-[#ECEFF3] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${p.name} down`}
                      disabled={idx === players.length - 1}
                      onClick={() => movePlayer(idx, 1)}
                      className="w-8 h-8 flex items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-[#ECEFF3] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    {/* ⋮ Action Menu */}
                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`More actions for ${p.name}`}
                        onClick={() =>
                          setOpenMenuPlayerId(menuOpen ? null : p.id)
                        }
                        className="w-8 h-8 flex items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#184285] hover:bg-[#F4F6F9] cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {menuOpen && (
                        <div className="absolute right-0 top-9 z-40 w-48 bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setCaptainByTeam((prev) => ({
                                ...prev,
                                [selectedTeamId]: p.id,
                              }));
                              setOpenMenuPlayerId(null);
                            }}
                            className="w-full px-3 py-2 text-left text-[#1E293B] hover:bg-[#F4F6F9] font-medium cursor-pointer flex items-center justify-between"
                          >
                            <span>Set Captain (C)</span>
                            {isCap && <span className="text-[#184285] font-bold">✓</span>}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setWkByTeam((prev) => ({
                                ...prev,
                                [selectedTeamId]: p.id,
                              }));
                              setOpenMenuPlayerId(null);
                            }}
                            className="w-full px-3 py-2 text-left text-[#1E293B] hover:bg-[#F4F6F9] font-medium cursor-pointer flex items-center justify-between"
                          >
                            <span>Set Wicketkeeper (WK)</span>
                            {isWk && <span className="text-[#0095D9] font-bold">✓</span>}
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              movePlayer(idx, -1);
                              setOpenMenuPlayerId(null);
                            }}
                            className="w-full px-3 py-2 text-left text-[#475569] hover:bg-[#F4F6F9] disabled:opacity-40 border-t border-[#E2E8F0] cursor-pointer"
                          >
                            Move Up in Order
                          </button>
                          <button
                            type="button"
                            disabled={idx === players.length - 1}
                            onClick={() => {
                              movePlayer(idx, 1);
                              setOpenMenuPlayerId(null);
                            }}
                            className="w-full px-3 py-2 text-left text-[#475569] hover:bg-[#F4F6F9] disabled:opacity-40 cursor-pointer"
                          >
                            Move Down in Order
                          </button>
                          {!lockedInPlay && players.length > 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                moveToBench(p.id);
                                setOpenMenuPlayerId(null);
                              }}
                              className="w-full px-3 py-2 text-left text-amber-700 hover:bg-amber-50 font-semibold border-t border-[#E2E8F0] cursor-pointer"
                            >
                              Move to Bench / Subs
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Substitutes / Bench */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-2.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
              <Users className="w-3.5 h-3.5 text-[#184285]" />
              Substitutes / Impact Bench ({subs.length})
            </div>
            {subs.length === 0 ? (
              <div className="px-4 py-3 text-xs text-[#64748B]">
                No players on bench. Use the ⋮ menu on an unused player above or add a player below.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {subs.map((sub) => (
                  <div
                    key={sub.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#1E293B]">
                        {sub.name}
                      </div>
                      <div className="text-[11px] text-[#64748B] capitalize">
                        {sub.role.replace('_', ' ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => promoteSub(sub.id)}
                      className="px-3 py-1.5 text-xs font-bold text-[#184285] bg-[#EFF6FF] border border-[#0095D9]/40 rounded-lg hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Add to XI
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add Player to Lineup */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 flex flex-wrap items-center gap-2 shadow-xs">
            <Shield className="w-4 h-4 text-[#184285] shrink-0" />
            <input
              type="text"
              placeholder="Add player name to XI..."
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addCustomPlayer()}
              className="flex-1 min-w-[150px] h-9 px-2.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
            />
            <select
              value={newPlayerRole}
              onChange={(e) => setNewPlayerRole(e.target.value as Player['role'])}
              className="h-9 px-2 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
            >
              <option value="batter">Batter</option>
              <option value="all_rounder">All-Rounder</option>
              <option value="keeper">Keeper</option>
              <option value="bowler">Bowler</option>
            </select>
            <button
              type="button"
              disabled={!newPlayerName.trim()}
              onClick={addCustomPlayer}
              className="h-9 px-3 text-xs font-bold bg-[#184285] text-white rounded-lg hover:bg-[#256BB2] disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
