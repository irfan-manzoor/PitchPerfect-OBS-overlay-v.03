import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Code2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { RecordDeliveryPayload } from '../engine/store';
import {
  ComputedBallSummary,
  ComputedMatchState,
  DeliveryEvent,
} from '../engine/types';
import { BallEditorModal } from './BallEditorModal';
import { ballToneClass } from './ScoreStrip';
import { SahirEmblem } from './SahirBrand';

interface EventLogViewProps {
  match: ComputedMatchState;
  events: DeliveryEvent[];
  onEditEvent: (
    eventId: string,
    patch: Partial<DeliveryEvent>,
    recomputeDownstreamStrike?: boolean,
    moveToInningsIndex?: number
  ) => void;
  onInsertEvent: (params: {
    innings: number;
    insertAtInningsIndex: number;
    payload: Omit<RecordDeliveryPayload, 'innings'>;
    recomputeDownstreamStrike?: boolean;
  }) => void;
  onDeleteEvent: (eventId: string, recomputeDownstreamStrike?: boolean) => void;
  onRewindToCount: (count: number) => void;
}

type LogFilter = 'all' | 'extras' | 'wickets' | 'boundaries' | 'warnings';

export const EventLogView: React.FC<EventLogViewProps> = ({
  match,
  events,
  onEditEvent,
  onInsertEvent,
  onDeleteEvent,
  onRewindToCount,
}) => {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [inningsFilter, setInningsFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [inspectEvent, setInspectEvent] = useState<DeliveryEvent | null>(null);
  const [editing, setEditing] = useState<DeliveryEvent | null>(null);
  const [insertModal, setInsertModal] = useState<{
    inningsNumber: number;
    insertAtInningsIndex: number;
    anchorLabel: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<DeliveryEvent | null>(null);

  const openEditor = (ev: DeliveryEvent) => {
    setEditing(ev);
  };

  const allSummaries = useMemo(() => {
    const out: {
      globalIndex: number;
      summary: ComputedBallSummary;
      battingShort: string;
      bowlerShort: string;
      strikerShort: string;
    }[] = [];
    const globalIdxMap = new Map<string, number>();
    events.forEach((ev, idx) => globalIdxMap.set(ev.eventId, idx + 1));

    match.inningsOrder.forEach((n) => {
      const inn = match.inningsMap[n];
      inn.ballSummaries.forEach((s) => {
        const bowler = inn.bowlingTeam.players.find((p) => p.id === s.event.bowlerId);
        const striker = inn.battingTeam.players.find((p) => p.id === s.event.strikerId);
        out.push({
          globalIndex: globalIdxMap.get(s.event.eventId) ?? 0,
          summary: s,
          battingShort: inn.battingTeam.shortCode,
          bowlerShort: bowler?.shortName ?? s.event.bowlerId,
          strikerShort: striker?.shortName ?? s.event.strikerId,
        });
      });
    });

    return out.sort((a, b) => a.globalIndex - b.globalIndex);
  }, [match, events]);

  const inningsIndexLookup = useMemo(() => {
    const map = new Map<string, number>();
    const counts = new Map<number, number>();
    events.forEach((ev) => {
      const c = counts.get(ev.innings) ?? 0;
      map.set(ev.eventId, c);
      counts.set(ev.innings, c + 1);
    });
    return map;
  }, [events]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allSummaries.filter((row) => {
      const s = row.summary;
      if (inningsFilter !== 'all' && String(s.event.innings) !== inningsFilter) return false;
      if (filter === 'extras' && !s.isExtra) return false;
      if (filter === 'wickets' && s.event.wicketType === 'none') return false;
      if (filter === 'boundaries' && !s.isBoundary) return false;
      if (filter === 'warnings' && s.warnings.length === 0) return false;
      if (q) {
        const hay = `${s.event.eventId} ${s.overLabel} ${s.code} ${row.strikerShort} ${row.bowlerShort} ${s.commentary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allSummaries, inningsFilter, filter, search]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1E293B]">
            Immutable Event Log
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Insert missed balls, edit any past delivery, rewind, or delete and re-index to recalculate match state.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs font-mono tabular-nums text-[#64748B]">
            {events.length} total event{events.length === 1 ? '' : 's'}
            {match.allWarnings.length > 0 && (
              <span className="ml-2 text-amber-700 font-bold">
                · {match.allWarnings.length} rule warning{match.allWarnings.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              setInsertModal({
                inningsNumber: match.activeInningsNumber,
                insertAtInningsIndex: match.activeInnings.ballSummaries.length,
                anchorLabel: `End (${match.activeInnings.oversDisplay})`,
              })
            }
            className="min-h-[36px] px-3 text-xs font-bold bg-[#184285] hover:bg-[#256BB2] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Insert Ball
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="scoresheet-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'All'],
              ['extras', 'Extras'],
              ['wickets', 'Wickets'],
              ['boundaries', 'Boundaries'],
              ['warnings', `Warnings (${match.allWarnings.length})`],
            ] as [LogFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                filter === id
                  ? 'bg-[#184285] text-white'
                  : 'bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1] hover:border-[#0095D9]'
              }`}
            >
              {label}
            </button>
          ))}

          {match.inningsOrder.length > 1 && (
            <select
              value={inningsFilter}
              onChange={(e) => setInningsFilter(e.target.value)}
              className="h-9 ml-1 px-2.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
            >
              <option value="all">All Innings</option>
              {match.inningsOrder.map((n) => (
                <option key={n} value={String(n)}>
                  Innings {n}
                </option>
              ))}
            </select>
          )}
        </div>

        <label className="relative flex items-center w-full sm:w-auto">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Filter batter, bowler, code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8 pr-3 w-full sm:w-56 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B] focus:outline-none focus:border-[#0095D9]"
          />
        </label>
      </div>

      {/* Table */}
      <div className="scoresheet-card overflow-hidden">
        <div className="max-h-[580px] overflow-auto modal-scroll">
          <table className="w-full text-xs">
            <thead>
              <tr className="sticky top-0 z-10 bg-[#ECEFF3] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                <th className="py-2.5 pl-4 text-left font-bold">#</th>
                <th className="py-2.5 px-2 text-left font-bold">Inn</th>
                <th className="py-2.5 px-2 text-left font-bold">Ball</th>
                <th className="py-2.5 px-2 text-left font-bold">Code</th>
                <th className="py-2.5 px-3 text-left font-bold">Matchup &amp; Commentary</th>
                <th className="py-2.5 px-2 text-right font-bold">Score</th>
                <th className="py-2.5 px-2 text-center font-bold">Legal</th>
                <th className="py-2.5 pr-4 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-[#64748B]">
                    <div className="inline-flex flex-col items-center gap-2.5">
                      <SahirEmblem className="w-7 h-7 opacity-40" />
                      <span>No events match the current filter.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const s = row.summary;
                  return (
                    <tr
                      key={s.event.eventId}
                      className={`hover:bg-[#EFF6FF]/60 transition-colors ${
                        s.warnings.length > 0 ? 'bg-amber-50/70' : 'odd:bg-white even:bg-[#F8FAFC]/70'
                      }`}
                    >
                      <td className="py-2.5 pl-4 font-mono tabular-nums text-[#64748B]">
                        {row.globalIndex}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-[#475569]">
                        {s.event.innings}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums font-bold text-[#184285]">
                        {s.overLabel}
                      </td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`inline-flex items-center justify-center min-w-[28px] px-2.5 py-0.5 font-mono tabular-nums font-bold border rounded-full ${ballToneClass(
                            s.code,
                            s.isWicket,
                            s.isBoundary,
                            s.isExtra
                          )}`}
                        >
                          {s.code}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#1E293B] max-w-md">
                        <div className="truncate font-medium">{s.commentary}</div>
                        {s.warnings.length > 0 && (
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>{s.warnings[0]}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#1E293B] whitespace-nowrap">
                        {s.teamScoreAfter}/{s.teamWicketsAfter}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-[11px] font-bold">
                        {s.event.isLegalDelivery ? (
                          <span className="text-emerald-700">Yes</span>
                        ) : (
                          <span className="text-amber-700">No</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setInsertModal({
                                inningsNumber: s.event.innings,
                                insertAtInningsIndex:
                                  inningsIndexLookup.get(s.event.eventId) ?? 0,
                                anchorLabel: `Before ${s.overLabel}`,
                              })
                            }
                            title={`Insert missed ball before ${s.overLabel}`}
                            className="px-2 py-1 text-[10px] font-bold uppercase text-[#184285] hover:bg-[#EFF6FF] border border-[#CBD5E1] rounded cursor-pointer"
                          >
                            Insert
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectEvent(s.event)}
                            title="Inspect raw event JSON"
                            className="p-2 text-[#64748B] hover:text-[#1E293B] hover:bg-[#ECEFF3] rounded cursor-pointer"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditor(s.event)}
                            title="Edit ball & recalculate downstream"
                            className="p-2 text-[#64748B] hover:text-[#0095D9] hover:bg-[#EFF6FF] rounded cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRewindToCount(row.globalIndex)}
                            title="Rewind log to just after this delivery"
                            className="p-2 text-[#64748B] hover:text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(s.event)}
                            title="Delete delivery & re-index"
                            className="p-2 text-[#64748B] hover:text-[#E14B5A] hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Raw Event JSON Modal */}
      {inspectEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-xl w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                Immutable DeliveryEvent · {inspectEvent.over}.{inspectEvent.ballInOver}
              </h3>
              <button
                type="button"
                onClick={() => setInspectEvent(null)}
                className="p-1.5 text-white/80 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="flex-1 min-h-0 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-xs font-mono leading-relaxed text-[#1E293B] bg-[#F8FAFC] overflow-auto modal-scroll">
              {JSON.stringify(inspectEvent, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* Edit Ball Modal */}
      {editing && (
        <BallEditorModal
          mode="edit"
          config={match.config}
          allEvents={events}
          inningsNumber={editing.innings}
          editingEvent={editing}
          onClose={() => setEditing(null)}
          onSaveEdit={({ eventId, patch, moveToInningsIndex }) =>
            onEditEvent(eventId, patch, true, moveToInningsIndex)
          }
          onInsert={(params) =>
            onInsertEvent({ ...params, recomputeDownstreamStrike: true })
          }
          onDelete={(eventId) => onDeleteEvent(eventId, true)}
        />
      )}

      {/* Insert Ball Modal */}
      {insertModal && (
        <BallEditorModal
          mode="insert"
          config={match.config}
          allEvents={events}
          inningsNumber={insertModal.inningsNumber}
          initialInsertIndex={insertModal.insertAtInningsIndex}
          anchorLabel={insertModal.anchorLabel}
          onClose={() => setInsertModal(null)}
          onSaveEdit={({ eventId, patch, moveToInningsIndex }) =>
            onEditEvent(eventId, patch, true, moveToInningsIndex)
          }
          onInsert={(params) =>
            onInsertEvent({ ...params, recomputeDownstreamStrike: true })
          }
        />
      )}

      {/* Delete Event Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#E14B5A] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Delete Delivery {confirmDelete.over}.{confirmDelete.ballInOver}?
              </h3>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <p className="text-xs text-[#475569] leading-relaxed">
                Deleting this ball removes it from the immutable event log, re-indexes subsequent balls in Innings {confirmDelete.innings}, and recalculates downstream strike and totals. Undo remains available.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEvent(confirmDelete.eventId, true);
                    setConfirmDelete(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#E14B5A] rounded-lg hover:bg-[#DC2626] cursor-pointer"
                >
                  Delete &amp; Recalculate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
