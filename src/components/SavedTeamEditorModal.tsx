import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardPaste,
  Plus,
  Trash2,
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

function buildBlankRoster(code: string, teamId: string, count = 11): Player[] {
  const safeCode = code || 'TM';
  return Array.from({ length: count }, (_, idx) => {
    const role: Player['role'] =
      idx === 4
        ? 'keeper'
        : idx < 4
          ? 'batter'
          : idx < 7
            ? 'all_rounder'
            : 'bowler';
    return {
      id: `${teamId}_p${idx + 1}`,
      name: `${safeCode} Player ${idx + 1}`,
      shortName: `${safeCode} ${idx + 1}`,
      role,
      battingStyle: 'RHB',
      bowlingStyle:
        role === 'bowler' || role === 'all_rounder' ? 'RM' : undefined,
      isCaptain: idx === 0,
      isWicketkeeper: idx === 4,
    };
  });
}

interface SavedTeamEditorModalProps {
  team: Team | null;
  onSave: (savedTeam: Team) => void;
  onDelete?: (teamId: string) => void;
  onClose: () => void;
}

export const SavedTeamEditorModal: React.FC<SavedTeamEditorModalProps> = ({
  team,
  onSave,
  onDelete,
  onClose,
}) => {
  const isNew = !team;
  const initialTeamId = useMemo(
    () =>
      team?.id ??
      `team_lib_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    [team]
  );

  const [name, setName] = useState<string>(team?.name ?? '');
  const [shortCode, setShortCode] = useState<string>(team?.shortCode ?? '');
  const [codeEditedManually, setCodeEditedManually] = useState<boolean>(
    Boolean(team)
  );
  const [color, setColor] = useState<string>(team?.color ?? '#184285');

  const [players, setPlayers] = useState<Player[]>(() => {
    if (team && team.players.length > 0) {
      return team.players.map((p) => ({ ...p }));
    }
    return buildBlankRoster('TM', initialTeamId, 11);
  });
  const [captainId, setCaptainId] = useState<string>(
    () => team?.captainId ?? players[0]?.id ?? ''
  );
  const [wicketkeeperId, setWicketkeeperId] = useState<string>(
    () =>
      team?.wicketkeeperId ??
      players.find((p) => p.role === 'keeper')?.id ??
      players[4]?.id ??
      players[0]?.id ??
      ''
  );

  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerRole, setNewPlayerRole] = useState<Player['role']>('batter');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!codeEditedManually) {
      setShortCode(suggestCode(val, ''));
    }
  };

  const handleMovePlayer = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= players.length) return;
    setPlayers((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleUpdatePlayerName = (playerId: string, nextName: string) => {
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === playerId
          ? {
              ...p,
              name: nextName,
              shortName: makeShortName(nextName || p.name),
            }
          : p
      )
    );
  };

  const handleUpdatePlayerRole = (
    playerId: string,
    role: Player['role']
  ) => {
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === playerId
          ? {
              ...p,
              role,
              bowlingStyle:
                role === 'bowler' || role === 'all_rounder'
                  ? p.bowlingStyle ?? 'RM'
                  : undefined,
            }
          : p
      )
    );
  };

  const handleAddPlayer = () => {
    const trimmed = newPlayerName.trim();
    if (!trimmed) return;
    const newId = `${initialTeamId}_p_${Date.now().toString(36).slice(-4)}_${players.length + 1}`;
    const nextPlayer: Player = {
      id: newId,
      name: trimmed,
      shortName: makeShortName(trimmed),
      role: newPlayerRole,
      battingStyle: 'RHB',
      bowlingStyle:
        newPlayerRole === 'bowler' || newPlayerRole === 'all_rounder'
          ? 'RM'
          : undefined,
    };
    setPlayers((prev) => [...prev, nextPlayer]);
    setNewPlayerName('');
    setError(null);
  };

  const handleRemovePlayer = (playerId: string) => {
    if (players.length <= 2) {
      setError('A saved team needs at least 2 players.');
      return;
    }
    const next = players.filter((p) => p.id !== playerId);
    setPlayers(next);
    if (captainId === playerId) setCaptainId(next[0]?.id ?? '');
    if (wicketkeeperId === playerId) setWicketkeeperId(next[0]?.id ?? '');
    setError(null);
  };

  const handleApplyPasted = () => {
    const names = parsePastedPlayers(pasteText);
    if (names.length === 0) return;
    const code = (shortCode.trim() || suggestCode(name, 'TM')).toUpperCase();
    const mapped: Player[] = names.map((nm, idx) => {
      const existing = players[idx];
      const role: Player['role'] =
        existing?.role ??
        (idx === 4
          ? 'keeper'
          : idx < 4
            ? 'batter'
            : idx < 7
              ? 'all_rounder'
              : 'bowler');
      return {
        id: existing?.id ?? `${initialTeamId}_p${idx + 1}`,
        name: nm,
        shortName: makeShortName(nm),
        role,
        battingStyle: existing?.battingStyle ?? 'RHB',
        bowlingStyle:
          role === 'bowler' || role === 'all_rounder'
            ? existing?.bowlingStyle ?? 'RM'
            : undefined,
      };
    });
    // Ensure clean minimum length if fewer than 2 pasted
    if (mapped.length < 2) {
      const filler = buildBlankRoster(code, initialTeamId, 11);
      for (let i = mapped.length; i < 11; i++) {
        mapped.push(filler[i]);
      }
    }
    setPlayers(mapped);
    if (!mapped.some((p) => p.id === captainId)) {
      setCaptainId(mapped[0]?.id ?? '');
    }
    if (!mapped.some((p) => p.id === wicketkeeperId)) {
      setWicketkeeperId(
        mapped.find((p) => p.role === 'keeper')?.id ??
          mapped[4]?.id ??
          mapped[0]?.id ??
          ''
      );
    }
    setShowPasteBox(false);
    setPasteText('');
    setError(null);
  };

  const handleSubmit = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a team name before saving.');
      return;
    }
    const cleanCode = (shortCode.trim() || suggestCode(trimmedName, 'TM'))
      .toUpperCase()
      .slice(0, 4);

    const normalizedPlayers = players.map((p, idx) => {
      const cleanName = p.name.trim() || `${cleanCode} Player ${idx + 1}`;
      return {
        ...p,
        name: cleanName,
        shortName: makeShortName(cleanName),
        isCaptain: p.id === captainId,
        isWicketkeeper: p.id === wicketkeeperId,
        isSubstitute: false,
      };
    });

    const finalCaptainId = normalizedPlayers.some((p) => p.id === captainId)
      ? captainId
      : normalizedPlayers[0]?.id;
    const finalWkId = normalizedPlayers.some((p) => p.id === wicketkeeperId)
      ? wicketkeeperId
      : normalizedPlayers.find((p) => p.role === 'keeper')?.id ??
        normalizedPlayers[normalizedPlayers.length - 1]?.id;

    onSave({
      id: initialTeamId,
      name: trimmedName,
      shortCode: cleanCode,
      color,
      captainId: finalCaptainId,
      wicketkeeperId: finalWkId,
      players: normalizedPlayers,
      substitutes: team?.substitutes ?? [],
    });
  };

  const effectiveCode = (shortCode || suggestCode(name, 'TM')).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-team-editor-title"
    >
      <div className="bg-[#F4F6F9] w-full sm:max-w-2xl max-h-[88dvh] min-h-0 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-[#E2E8F0] flex flex-col">
        {/* Royal Blue Header */}
        <div className="bg-[#184285] text-white px-4 h-14 flex items-center justify-between gap-2 shrink-0 border-b border-[#12336B]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-2.5 text-sm font-medium text-white/90 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
          <h2
            id="saved-team-editor-title"
            className="font-display text-base font-bold tracking-tight truncate"
          >
            {isNew ? 'Create Saved Team' : `Edit ${team.name}`}
          </h2>
          <button
            type="button"
            onClick={handleSubmit}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#0095D9] hover:bg-[#0284C7] text-white text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            Save
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
          {error && (
            <div className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* Team Details Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
            <div className="px-4 py-2 bg-[#ECEFF3] flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Team Identity
              </span>
              <span
                className="px-2 py-0.5 rounded font-mono text-[10px] font-extrabold text-white"
                style={{ backgroundColor: color }}
              >
                {effectiveCode}
              </span>
            </div>

            <label className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                Team Name
              </span>
              <input
                type="text"
                placeholder="e.g. Sahir Strikers"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="h-9 flex-1 min-w-0 max-w-[58%] sm:max-w-[260px] px-3 text-sm text-right font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
              />
            </label>

            <label className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-[#1E293B] shrink-0">
                Short Code
              </span>
              <input
                type="text"
                maxLength={4}
                placeholder="SAH"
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
                  const active = color === col;
                  return (
                    <button
                      key={col}
                      type="button"
                      aria-label={`Select color ${col}`}
                      onClick={() => setColor(col)}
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

          {/* Squad & Default C / WK */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-4 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-[#184285]" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Squad &amp; Default Roles ({players.length} Players)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="text-[11px] font-bold text-[#184285] hover:text-[#0095D9] inline-flex items-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                {showPasteBox ? 'Hide Quick Paste' : 'Quick Paste Roster'}
              </button>
            </div>

            {showPasteBox && (
              <div className="p-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col gap-2">
                <textarea
                  rows={4}
                  placeholder="Paste player names (one per line or comma-separated)..."
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  className="w-full p-2.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#64748B]">
                    Replaces roster order while preserving roles where available.
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyPasted}
                    className="min-h-[34px] px-3 rounded-lg bg-[#184285] text-white text-xs font-bold cursor-pointer"
                  >
                    Apply List
                  </button>
                </div>
              </div>
            )}

            {/* Add Player Inline Bar */}
            <div className="p-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                placeholder="Add player full name..."
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPlayer();
                  }
                }}
                className="h-9 flex-1 min-w-[160px] px-3 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
              />
              <select
                aria-label="New player role"
                value={newPlayerRole}
                onChange={(e) =>
                  setNewPlayerRole(e.target.value as Player['role'])
                }
                className="h-9 px-2.5 text-xs font-semibold bg-white border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
              >
                <option value="batter">Batter</option>
                <option value="all_rounder">All-Rounder</option>
                <option value="keeper">Keeper</option>
                <option value="bowler">Bowler</option>
              </select>
              <button
                type="button"
                onClick={handleAddPlayer}
                disabled={!newPlayerName.trim()}
                className="h-9 px-3 rounded-lg bg-[#184285] hover:bg-[#256BB2] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {/* Player Rows */}
            <div className="divide-y divide-[#E2E8F0]">
              {players.map((p, idx) => {
                const isC = p.id === captainId;
                const isWK = p.id === wicketkeeperId;
                return (
                  <div
                    key={p.id}
                    className="px-3 sm:px-4 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2 hover:bg-[#F8FAFC]"
                  >
                    <span className="w-6 text-center font-mono tabular-nums text-xs font-bold text-[#64748B] shrink-0">
                      {idx + 1}
                    </span>

                    <input
                      type="text"
                      aria-label={`Player ${idx + 1} name`}
                      value={p.name}
                      onChange={(e) =>
                        handleUpdatePlayerName(p.id, e.target.value)
                      }
                      className="h-9 flex-1 min-w-[130px] px-2.5 text-sm font-medium bg-white border border-[#E2E8F0] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
                    />

                    <select
                      aria-label={`${p.name} role`}
                      value={p.role}
                      onChange={(e) =>
                        handleUpdatePlayerRole(
                          p.id,
                          e.target.value as Player['role']
                        )
                      }
                      className="h-9 px-2 text-[11px] font-semibold bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#475569] focus:outline-none focus:border-[#0095D9]"
                    >
                      <option value="batter">BAT</option>
                      <option value="all_rounder">ALL</option>
                      <option value="keeper">WK</option>
                      <option value="bowler">BOWL</option>
                    </select>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCaptainId(p.id)}
                        title="Set as Default Captain"
                        className={`h-8 w-8 rounded-lg font-mono text-[11px] font-extrabold border transition-colors cursor-pointer ${
                          isC
                            ? 'bg-[#184285] text-white border-[#184285]'
                            : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-[#0095D9]'
                        }`}
                      >
                        C
                      </button>
                      <button
                        type="button"
                        onClick={() => setWicketkeeperId(p.id)}
                        title="Set as Default Wicketkeeper"
                        className={`h-8 px-2 rounded-lg font-mono text-[11px] font-extrabold border transition-colors cursor-pointer ${
                          isWK
                            ? 'bg-[#0095D9] text-white border-[#0095D9]'
                            : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-[#0095D9]'
                        }`}
                      >
                        WK
                      </button>

                      <button
                        type="button"
                        aria-label={`Move ${p.name} up`}
                        disabled={idx === 0}
                        onClick={() => handleMovePlayer(idx, -1)}
                        className="h-8 w-7 rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${p.name} down`}
                        disabled={idx === players.length - 1}
                        onClick={() => handleMovePlayer(idx, 1)}
                        className="h-8 w-7 rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => handleRemovePlayer(p.id)}
                        className="h-8 w-7 rounded-lg border border-[#E2E8F0] bg-white text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Delete Saved Team */}
          {!isNew && onDelete && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#1E293B]">
                  Remove Team from Library
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Existing match scorecards keep their recorded squads.
                </div>
              </div>
              {confirmDelete ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[34px] px-3 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(team.id)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#E14B5A] text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[36px] px-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Team
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
