import React from 'react';
import { AlertTriangle, Trash2, Trophy, X } from 'lucide-react';
import { SahirEmblem } from './SahirBrand';

export interface DeleteMatchTarget {
  matchId: string;
  title: string;
  subtitle?: string;
  teamA: {
    name: string;
    shortCode: string;
    color?: string;
    score?: string | null;
  };
  teamB: {
    name: string;
    shortCode: string;
    color?: string;
    score?: string | null;
  };
  statusLabel: 'LIVE' | 'COMPLETED' | 'NO RESULT' | 'UPCOMING';
  resultText?: string;
  ballCount: number;
  source: 'standalone' | 'tournament';
  tournamentContext?: {
    tournamentId: string;
    tournamentName: string;
    fixtureId: string;
    fixtureLabel: string;
    isKnockout: boolean;
    isCustom: boolean;
    willRemoveFixture: boolean;
  };
}

interface DeleteMatchConfirmModalProps {
  target: DeleteMatchTarget;
  onCancel: () => void;
  onConfirm: (target: DeleteMatchTarget) => void;
}

export const DeleteMatchConfirmModal: React.FC<DeleteMatchConfirmModalProps> = ({
  target,
  onCancel,
  onConfirm,
}) => {
  const isTournament = target.source === 'tournament' && Boolean(target.tournamentContext);
  const trnCtx = target.tournamentContext;

  const statusPillClass =
    target.statusLabel === 'LIVE'
      ? 'bg-[#EFF6FF] text-[#184285] border-[#0095D9]/45'
      : target.statusLabel === 'COMPLETED'
        ? 'bg-[#ECFDF5] text-[#059669] border-[#10B981]/35'
        : target.statusLabel === 'NO RESULT'
          ? 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40'
          : 'bg-[#F4F6F9] text-[#64748B] border-[#E2E8F0]';

  const warningHeading = isTournament
    ? trnCtx?.willRemoveFixture
      ? 'Tournament Fixture & Standings Impact'
      : 'Tournament Standings & Bracket Impact'
    : 'Permanent Match Removal';

  const warningBody = isTournament
    ? trnCtx?.willRemoveFixture
      ? 'Removing this match will permanently delete the fixture and its ball-by-ball event log, and recalculate the Points Table, Net Run Rate (NRR), and Tournament Leaderboards.'
      : trnCtx?.isKnockout
        ? 'Removing this knockout match result will delete its ball-by-ball event log, recalculate Tournament Leaderboards, reset this fixture slot to Upcoming, and clear or flag any downstream playoff assignments dependent on this match.'
        : 'Removing this match will delete its ball-by-ball event log, recalculate the Points Table, Net Run Rate (NRR), and Tournament Leaderboards, and reset any linked fixture slot to Upcoming.'
    : 'Deleting this match permanently removes the match record and its ball-by-ball event log from active state, local storage, and synced storage. Your saved teams and player rosters will stay intact.';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Delete Match"
      onClick={onCancel}
    >
      <div
        className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[88dvh] min-h-0 overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Royal-Blue Header Bar */}
        <header className="bg-[#184285] text-white px-4 h-14 flex items-center justify-between border-b border-[#0095D9]/40 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[38px] px-2 text-xs font-semibold text-white/90 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <SahirEmblem className="w-5 h-5 shrink-0" />
            <h2 className="font-display text-base font-bold text-white truncate">
              Delete Match
            </h2>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-white/80 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-4 flex flex-col gap-3.5">
          {/* Match Summary Card */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Match Summary
              </span>
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] font-extrabold uppercase tracking-wider border whitespace-nowrap ${statusPillClass}`}
              >
                {target.statusLabel}
              </span>
            </div>

            <div className="p-3.5 flex flex-col gap-2.5">
              {(target.subtitle || trnCtx) && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#184285] min-w-0">
                  {trnCtx && <Trophy className="w-3.5 h-3.5 text-[#0095D9] shrink-0" />}
                  <span className="truncate">
                    {trnCtx
                      ? `${trnCtx.tournamentName} · ${trnCtx.fixtureLabel}`
                      : target.subtitle}
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                {[target.teamA, target.teamB].map((team, idx) => (
                  <div
                    key={`${team.shortCode}_${idx}`}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center font-mono text-[10px] font-extrabold text-white shrink-0"
                        style={{ backgroundColor: team.color || '#184285' }}
                      >
                        {team.shortCode.slice(0, 3)}
                      </span>
                      <span className="text-sm font-semibold text-[#1E293B] truncate">
                        {team.name}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-bold text-[#1E293B] shrink-0">
                      {team.score ?? '—'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#475569] truncate">
                  {target.resultText || target.title}
                </span>
                <span className="font-mono tabular-nums text-[#64748B] shrink-0">
                  {target.ballCount} {target.ballCount === 1 ? 'ball' : 'balls'} logged
                </span>
              </div>
            </div>
          </section>

          {/* Destructive Impact Warning */}
          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <div className="font-bold text-[#991B1B]">{warningHeading}</div>
              <p className="text-[#7F1D1D] mt-1">{warningBody}</p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <footer className="px-4 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] bg-white border-t border-[#E2E8F0] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] text-xs font-semibold text-[#475569] whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(target)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            Delete Match
          </button>
        </footer>
      </div>
    </div>
  );
};
