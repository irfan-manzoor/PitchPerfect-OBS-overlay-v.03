import React, { useState } from 'react';
import { Undo2, Redo2, Download, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { ComputedMatchState } from '../engine/types';
import { darkBallTileClass } from './ScoringConsoleView';

interface ScoreStripProps {
  match: ComputedMatchState;
  undoCount: number;
  redoCount: number;
  lastActionLabel: string;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onExportJson: () => void;
  onOpenSetup: () => void;
  onSelectInnings: (inningsNumber: number) => void;
  onStartSecondInnings: () => void;
  onStartSuperOver: () => void;
  onResolveTieSplitPoints?: () => void;
}

export function ballToneClass(
  code: string,
  isWicket: boolean,
  isBoundary: boolean,
  isExtra: boolean
): string {
  return darkBallTileClass(code, isWicket, isBoundary, isExtra);
}

export const ScoreStrip: React.FC<ScoreStripProps> = ({
  match,
  undoCount,
  redoCount,
  lastActionLabel,
  onUndo,
  onRedo,
  onReset,
  onExportJson,
  onOpenSetup,
  onSelectInnings,
  onStartSecondInnings,
  onStartSuperOver,
  onResolveTieSplitPoints,
}) => {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const inn = match.activeInnings;
  const currentOver = inn.overs[inn.overs.length - 1];
  const currentOverBalls =
    currentOver && !currentOver.isComplete ? currentOver.balls : [];

  return (
    <>
      <section className="bg-white border-b border-[#E2E8F0] shadow-xs">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B]">
              <span className="font-bold text-[#184285]">
                {match.config.format === 'CUSTOM'
                  ? `Custom ${match.config.totalOvers} Ov`
                  : match.config.format}
              </span>
              <span aria-hidden="true">·</span>
              <span>{match.config.venue}</span>
              {inn.isSuperOver && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-[#E14B5A]">
                    Super Over {inn.superOverRound}
                  </span>
                </>
              )}
              {inn.activePowerplay && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-[#0095D9]">
                    {inn.activePowerplay.label}
                  </span>
                </>
              )}
              {inn.isDlsApplied && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-amber-700">
                    DLS ({inn.totalOversAllowed} ov)
                  </span>
                </>
              )}
              {inn.isFreeHit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-amber-700">FREE HIT</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-lg font-bold text-[#475569]">
                  {inn.battingTeam.shortCode}
                </span>
                <span className="font-mono tabular-nums text-3xl font-extrabold tracking-tight text-[#1E293B]">
                  {inn.runs}/{inn.wickets}
                </span>
                <span className="font-mono tabular-nums text-sm text-[#64748B]">
                  ({inn.oversDisplay} / {inn.totalOversAllowed} ov)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[#64748B]">
                <span>
                  CRR <strong className="text-[#1E293B]">{inn.currentRunRate.toFixed(2)}</strong>
                </span>
                <span>
                  Rem <strong className="text-[#1E293B]">{inn.remainingBalls}b</strong>
                </span>
                {inn.target !== null && (
                  <>
                    <span>
                      Target <strong className="text-[#1E293B]">{inn.target}</strong>
                    </span>
                    <span>
                      Need <strong className="text-emerald-700">{inn.runsNeeded}</strong>
                    </span>
                    <span>
                      RRR{' '}
                      <strong className="text-amber-700">
                        {inn.requiredRunRate !== null ? inn.requiredRunRate.toFixed(2) : '—'}
                      </strong>
                    </span>
                  </>
                )}
                <span>
                  Ext <strong className="text-[#1E293B]">{inn.extras.total}</strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
              <span className="font-semibold text-[#1E293B]">{match.resultText}</span>
              {match.inningsOrder.length > 1 && (
                <div className="flex items-center gap-1">
                  {match.inningsOrder.map((n) => {
                    const st = match.inningsMap[n];
                    const active = n === match.activeInningsNumber;
                    const lbl =
                      n <= 2
                        ? `Inn ${n}`
                        : `SO${Math.ceil((n - 2) / 2)}.${n % 2 === 1 ? 1 : 2}`;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onSelectInnings(n)}
                        className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#184285] text-white border-[#184285] font-bold'
                            : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#0095D9]'
                        }`}
                      >
                        {lbl}: {st.runs}/{st.wickets}
                      </button>
                    );
                  })}
                </div>
              )}
              {match.canStartSecondInnings && (
                <button
                  type="button"
                  onClick={onStartSecondInnings}
                  className="px-2.5 py-1 text-xs font-bold text-white bg-[#184285] rounded hover:bg-[#256BB2] transition-colors cursor-pointer"
                >
                  Start 2nd Innings
                </button>
              )}
              {match.canStartSuperOver && (
                <button
                  type="button"
                  onClick={onStartSuperOver}
                  className="px-2.5 py-1 text-xs font-bold text-white bg-[#E14B5A] rounded hover:bg-[#DC2626] transition-colors cursor-pointer"
                >
                  Start Super Over
                </button>
              )}
              {match.canSplitTiePoints && onResolveTieSplitPoints && (
                <button
                  type="button"
                  onClick={onResolveTieSplitPoints}
                  className="px-2.5 py-1 text-xs font-bold text-white bg-amber-600 rounded hover:bg-amber-700 transition-colors cursor-pointer"
                >
                  Split Points
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={onUndo}
                disabled={undoCount === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[#1E293B] hover:border-[#184285] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo{undoCount > 0 ? ` (${undoCount})` : ''}
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={redoCount === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[#1E293B] hover:border-[#184285] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
                Redo{redoCount > 0 ? ` (${redoCount})` : ''}
              </button>
              <button
                type="button"
                onClick={onOpenSetup}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[#1E293B] hover:border-[#0095D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Rules
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[#1E293B] hover:border-[#184285] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[#475569] hover:border-[#E14B5A] hover:text-[#E14B5A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>

            <div className="flex items-center gap-2 min-h-[26px]">
              <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                {currentOverBalls.length > 0 ? 'This over' : lastActionLabel}
              </span>
              {currentOverBalls.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {currentOverBalls.map((b) => (
                    <span
                      key={b.event.eventId}
                      className={`min-w-[28px] h-7 px-2 inline-flex items-center justify-center text-[11px] font-mono tabular-nums font-semibold border rounded-full ${ballToneClass(
                        b.code,
                        b.isWicket,
                        b.isBoundary,
                        b.isExtra
                      )}`}
                      title={b.commentary}
                    >
                      {b.code}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Reset Match?
              </h3>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <p className="text-xs text-[#475569] leading-relaxed">
                This will clear the current ball-by-ball log ({match.totalEvents} recorded{' '}
                {match.totalEvents === 1 ? 'delivery' : 'deliveries'}) and start a fresh match from 0.0 overs. You can still undo immediately afterward if needed.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetOpen(false);
                    onReset();
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#E14B5A] rounded-lg hover:bg-[#DC2626] cursor-pointer"
                >
                  Confirm Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
