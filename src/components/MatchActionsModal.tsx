import React from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  CloudRain,
  Flag,
  Flame,
  PlusCircle,
  RefreshCw,
  Settings,
  ShieldAlert,
  Trash2,
  Trophy,
  Tv,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { ComputedMatchState } from '../engine/types';

interface MatchActionsModalProps {
  match: ComputedMatchState;
  hasSubstitutes: boolean;
  tournamentContext?: { tournamentName: string; fixtureLabel: string } | null;
  onClose: () => void;
  onSwapStrike: () => void;
  onOpenRetireBatter: () => void;
  onOpenDlsTarget: () => void;
  onOpenChangeBowler: () => void;
  onOpenEditBatters: () => void;
  onOpenEditLineups: () => void;
  onOpenMatchSettings?: () => void;
  onOpenImpactSub: () => void;
  onOpenInsertBall: () => void;
  onOpenEndInnings: () => void;
  onOpenFinishMatch: () => void;
  onStartNextInnings: () => void;
  onStartSuperOver: () => void;
  onSplitTiePoints: () => void;
  onOpenDeleteMatch?: () => void;
  onOpenBroadcastSync?: () => void;
}

interface ActionRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'accent' | 'warning' | 'danger';
  badge?: string;
}

const ActionRow: React.FC<ActionRowProps> = ({
  icon,
  title,
  subtitle,
  onClick,
  disabled,
  tone = 'default',
  badge,
}) => {
  const toneClasses =
    tone === 'accent'
      ? 'hover:bg-[#EFF6FF] border-[#0095D9]/50 bg-[#F0F9FF]'
      : tone === 'warning'
        ? 'hover:bg-amber-50 border-amber-300 bg-amber-50/60'
        : tone === 'danger'
          ? 'hover:bg-rose-50 border-rose-200 bg-rose-50/60'
          : 'hover:bg-[#F8FAFC] border-[#E2E8F0] bg-white';

  const iconBg =
    tone === 'accent'
      ? 'bg-[#DBEAFE] border-[#0095D9]/30'
      : tone === 'warning'
        ? 'bg-amber-100 border-amber-200'
        : tone === 'danger'
          ? 'bg-rose-100 border-rose-200'
          : 'bg-[#F4F6F9] border-[#E2E8F0]';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${toneClasses}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${iconBg}`}>
          {icon}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[#1E293B] truncate flex items-center gap-2">
            <span>{title}</span>
            {badge && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[#EFF6FF] text-[#184285] border border-[#0095D9]/40">
                {badge}
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#64748B] truncate mt-0.5">
            {subtitle}
          </div>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
    </button>
  );
};

export const MatchActionsModal: React.FC<MatchActionsModalProps> = ({
  match,
  hasSubstitutes,
  tournamentContext,
  onClose,
  onSwapStrike,
  onOpenRetireBatter,
  onOpenDlsTarget,
  onOpenChangeBowler,
  onOpenEditBatters,
  onOpenEditLineups,
  onOpenMatchSettings,
  onOpenImpactSub,
  onOpenInsertBall,
  onOpenEndInnings,
  onOpenFinishMatch,
  onStartNextInnings,
  onStartSuperOver,
  onSplitTiePoints,
  onOpenDeleteMatch,
  onOpenBroadcastSync,
}) => {
  const inn = match.activeInnings;
  const curBowler = inn.bowlers.find((b) => b.playerId === inn.currentBowlerId);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Match Actions"
    >
      <div className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[88dvh] min-h-0">
        {/* Royal-Blue Header */}
        <header className="bg-[#184285] px-5 py-3.5 border-b border-[#0095D9]/40 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Match Actions
            </h2>
            <p className="text-[11px] font-mono tabular-nums text-[#9BD2E9]">
              {inn.battingTeam.shortCode} {inn.runs}/{inn.wickets} ({inn.oversDisplay} ov) · Innings {inn.inningsNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Match Actions"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white/85 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 min-h-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto modal-scroll flex flex-col gap-4">
          {tournamentContext && (
            <div className="px-3.5 py-2 rounded-xl bg-[#EFF6FF] border border-[#0095D9]/35 flex items-center gap-2 text-xs font-medium text-[#184285]">
              <Trophy className="w-3.5 h-3.5 text-[#0095D9] shrink-0" />
              <span className="truncate">
                {tournamentContext.tournamentName} · {tournamentContext.fixtureLabel} (Syncs automatically)
              </span>
            </div>
          )}

          {/* Contextual Transition Actions (when Innings Break or Tie) */}
          {(match.canStartSecondInnings ||
            match.status === 'super_over_break' ||
            match.canStartSuperOver ||
            match.canSplitTiePoints) && (
            <div className="flex flex-col gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                Match Transitions
              </div>
              {(match.canStartSecondInnings || match.status === 'super_over_break') && (
                <ActionRow
                  icon={<Flame className="w-4 h-4 text-[#0095D9]" />}
                  title={
                    match.status === 'super_over_break'
                      ? 'Start Super Over Chase'
                      : 'Start 2nd Innings'
                  }
                  subtitle={`Target ${inn.runs + 1} for ${inn.bowlingTeam.name}`}
                  tone="accent"
                  onClick={() => {
                    onClose();
                    onStartNextInnings();
                  }}
                />
              )}
              {match.canStartSuperOver && (
                <ActionRow
                  icon={<Flame className="w-4 h-4 text-[#E14B5A]" />}
                  title="Start Super Over"
                  subtitle="Scores are tied — play 1-over / 2-wicket tie-breaker"
                  tone="danger"
                  onClick={() => {
                    onClose();
                    onStartSuperOver();
                  }}
                />
              )}
              {match.canSplitTiePoints && (
                <ActionRow
                  icon={<Flag className="w-4 h-4 text-amber-600" />}
                  title="Finalize Tie (Split Points)"
                  subtitle="Award 1 point each in standings without Super Over"
                  tone="warning"
                  onClick={() => {
                    onClose();
                    onSplitTiePoints();
                  }}
                />
              )}
            </div>
          )}

          {/* Crease, Bowler & Timeline */}
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
              Crease, Bowler &amp; Timeline
            </div>
            <ActionRow
              icon={<ArrowLeftRight className="w-4 h-4 text-[#184285]" />}
              title="Swap Strike"
              subtitle="Manually switch striker and non-striker at the crease"
              disabled={inn.isComplete}
              onClick={() => {
                onSwapStrike();
                onClose();
              }}
            />
            <ActionRow
              icon={<RefreshCw className="w-4 h-4 text-[#0095D9]" />}
              title="Change Bowler"
              subtitle={
                curBowler
                  ? `Current: ${curBowler.player.shortName} (${curBowler.oversDisplay}-${curBowler.maidens}-${curBowler.runsConceded}-${curBowler.wickets})`
                  : 'Select active or next-over bowler'
              }
              disabled={inn.isComplete}
              onClick={() => {
                onClose();
                onOpenChangeBowler();
              }}
            />
            <ActionRow
              icon={<UserMinus className="w-4 h-4 text-amber-600" />}
              title="Retire Batter"
              subtitle="Record Retired Hurt or Retired Out and select incoming batter"
              disabled={inn.isComplete}
              onClick={() => {
                onClose();
                onOpenRetireBatter();
              }}
            />
            <ActionRow
              icon={<Users className="w-4 h-4 text-[#256BB2]" />}
              title="Change Batters at Crease"
              subtitle="Adjust current Striker or Non-Striker selection"
              disabled={inn.isComplete}
              onClick={() => {
                onClose();
                onOpenEditBatters();
              }}
            />
            <ActionRow
              icon={<PlusCircle className="w-4 h-4 text-emerald-600" />}
              title="Insert Missed Ball"
              subtitle="Insert a delivery at any point in the innings timeline & recompute"
              onClick={() => {
                onClose();
                onOpenInsertBall();
              }}
            />
          </div>

          {/* Lineups, Target & Settings */}
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
              Lineups, Target &amp; Settings
            </div>
            <ActionRow
              icon={<Users className="w-4 h-4 text-[#184285]" />}
              title="Edit Lineups (C, WK, Batting Order &amp; Subs)"
              subtitle="Drag to reorder batting XI, assign C/WK, or manage subs"
              onClick={() => {
                onClose();
                onOpenEditLineups();
              }}
            />
            {hasSubstitutes && (
              <ActionRow
                icon={<Users className="w-4 h-4 text-emerald-600" />}
                title="Activate Impact / Substitute Player"
                subtitle="Bring a bench substitute into the active match squad"
                onClick={() => {
                  onClose();
                  onOpenImpactSub();
                }}
              />
            )}
            <ActionRow
              icon={<CloudRain className="w-4 h-4 text-amber-600" />}
              title="Edit / Adjust Target (DLS / Revised Target)"
              subtitle={
                match.config.dlsOverride.enabled
                  ? `Active: Target ${match.config.dlsOverride.targetRuns ?? match.config.dlsOverride.revisedTarget} in ${match.config.dlsOverride.revisedOvers} ov`
                  : 'Set rain-revised overs & target for 2nd-innings chase'
              }
              badge={match.config.dlsOverride.enabled ? 'ACTIVE' : undefined}
              tone={match.config.dlsOverride.enabled ? 'warning' : 'default'}
              onClick={() => {
                onClose();
                onOpenDlsTarget();
              }}
            />
            {onOpenMatchSettings && (
              <ActionRow
                icon={<Settings className="w-4 h-4 text-[#184285]" />}
                title="Match &amp; App Settings"
                subtitle="Overs, wide/NB values, re-bowl rules, confirm balls, wagon wheels"
                onClick={() => {
                  onClose();
                  onOpenMatchSettings();
                }}
              />
            )}
            {onOpenBroadcastSync && (
              <ActionRow
                icon={<Tv className="w-4 h-4 text-[#0095D9]" />}
                title="OBS Broadcast Overlay &amp; Live Sync"
                subtitle="Copy transparent OBS Browser Source URL, switch lower-third / scorecard / graphs"
                tone="accent"
                onClick={() => {
                  onClose();
                  onOpenBroadcastSync();
                }}
              />
            )}
          </div>

          {/* Close Innings / End Match */}
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
              Innings &amp; Match Completion
            </div>
            <ActionRow
              icon={<Flag className="w-4 h-4 text-amber-600" />}
              title="Close Innings"
              subtitle="Declare, forfeit, or close the current innings early"
              disabled={inn.isComplete}
              tone="warning"
              onClick={() => {
                onClose();
                onOpenEndInnings();
              }}
            />
            <ActionRow
              icon={<ShieldAlert className="w-4 h-4 text-[#E14B5A]" />}
              title="End Match / Declare Result"
              subtitle={
                tournamentContext
                  ? 'Finalize result or No Result and sync to tournament standings'
                  : 'Award match winner or abandon as No Result'
              }
              disabled={match.status === 'completed' || match.status === 'no_result'}
              tone="danger"
              onClick={() => {
                onClose();
                onOpenFinishMatch();
              }}
            />
            {onOpenDeleteMatch && (
              <ActionRow
                icon={<Trash2 className="w-4 h-4 text-[#DC2626]" />}
                title="Delete Match"
                subtitle={
                  tournamentContext
                    ? 'Remove match result & recalculate tournament standings'
                    : 'Discard this match and remove its ball-by-ball event log'
                }
                tone="danger"
                onClick={() => {
                  onClose();
                  onOpenDeleteMatch();
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
