import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Flame,
  Flag,
  Image,
  Palette,
  Share2,
  ShieldAlert,
  Tv,
  X,
} from 'lucide-react';
import { getPlayerRoleTags } from '../engine/seed';
import { ComputedMatchState, DeliveryEvent } from '../engine/types';
import { AppScoringSettings } from '../services/appSettings';
import { BrandSettings } from '../services/brandSettings';
import {
  downloadMatchSummaryPdf,
  downloadMatchSummaryPng,
  exportMatchScorecardCsv,
  exportMatchScorecardJson,
} from '../services/exportService';
import { PostMatchEditorial } from '../services/offlineStorage';
import { MatchAnalyticsCharts } from './MatchAnalyticsCharts';
import { PostMatchEditorialCard } from './PostMatchEditorialCard';
import { SahirEmblem, SahirLogo } from './SahirBrand';
import { WagonWheelAnalytics } from './WagonWheelAnalytics';

interface ScorecardViewProps {
  match: ComputedMatchState;
  events: readonly DeliveryEvent[];
  editorial: PostMatchEditorial | null;
  brandSettings: BrandSettings;
  appSettings?: AppScoringSettings;
  onSaveEditorial: (editorial: PostMatchEditorial) => void;
  onOpenBackup: () => void;
  onOpenBrandSettings: () => void;
  onOpenMatchSettings?: () => void;
  onBackToScore?: () => void;
  onCloseInnings?: (
    inningsNumber: number,
    reason: 'declared' | 'forfeited' | 'abandoned',
    note?: string
  ) => void;
  onStartNextInnings?: () => void;
  onStartSuperOver?: () => void;
  onEndMatch?: (
    outcome: 'no_result' | 'winner',
    winnerTeamId: string | null,
    reasonText?: string
  ) => void;
  onOpenBroadcastSync?: () => void;
}

export const ScorecardView: React.FC<ScorecardViewProps> = ({
  match,
  events,
  editorial,
  brandSettings,
  appSettings,
  onSaveEditorial,
  onOpenBackup,
  onOpenBrandSettings,
  onOpenMatchSettings,
  onBackToScore,
  onCloseInnings,
  onStartNextInnings,
  onStartSuperOver,
  onEndMatch,
  onOpenBroadcastSync,
}) => {
  const [selectedInnings, setSelectedInnings] = useState<number>(match.activeInningsNumber);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const [showCloseInningsModal, setShowCloseInningsModal] = useState(false);
  const [closeReason, setCloseReason] = useState<'declared' | 'forfeited' | 'abandoned'>('declared');
  const [closeNote, setCloseNote] = useState('');

  const [showEndMatchModal, setShowEndMatchModal] = useState(false);
  const [endOutcome, setEndOutcome] = useState<'no_result' | 'winner'>('no_result');
  const [endWinnerId, setEndWinnerId] = useState<string>(match.config.teamA.id);
  const [endReason, setEndReason] = useState('');

  useEffect(() => {
    setSelectedInnings(match.activeInningsNumber);
  }, [match.config.matchId, match.activeInningsNumber]);

  useEffect(() => {
    if (!match.inningsMap[selectedInnings]) {
      setSelectedInnings(match.activeInningsNumber);
    }
  }, [match.inningsMap, match.activeInningsNumber, selectedInnings]);

  const inn = match.inningsMap[selectedInnings] ?? match.activeInnings;

  const batted = inn.batters.filter((b) => b.didBat);
  const didNotBat = inn.batters.filter((b) => !b.didBat);
  const bowled = inn.bowlers.filter(
    (bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0
  );
  const maxPartnershipRuns = Math.max(1, ...inn.partnerships.map((p) => p.runs));

  const handlePng = async (tryShare = false) => {
    const mode = await downloadMatchSummaryPng(
      match,
      editorial,
      tryShare,
      brandSettings
    );
    setExportNotice(
      mode === 'shared'
        ? 'Shared branded Match Summary Card.'
        : `Downloaded branded Match Summary Card (.png · ${brandSettings.exportTheme}).`
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-5 flex flex-col gap-5 pb-24 md:pb-12">
      {/* Sahir Associates Royal-Blue Scorecard Header */}
      <div className="relative overflow-hidden bg-[#184285] border border-[#184285] rounded-2xl p-4 sm:p-5 shadow-md text-white">
        <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 opacity-10">
          <SahirEmblem className="w-28 h-28" />
        </div>

        {/* Top bar: Back / Score | Scorecard | Done */}
        <div className="relative flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/15">
          <div className="flex items-center gap-2 min-w-0">
            {onBackToScore && (
              <button
                type="button"
                onClick={onBackToScore}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
            )}
            <span className="sm:hidden inline-flex items-center justify-center bg-white rounded-lg p-1.5 shadow-xs shrink-0">
              <SahirEmblem className="w-4 h-4" />
            </span>
            <span className="hidden sm:inline-flex shrink-0">
              <SahirLogo
                organizationName={brandSettings.organizationName}
                size="sm"
                pillSurface
              />
            </span>
          </div>

          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white truncate">
            Scorecard
          </span>

          {onBackToScore ? (
            <button
              type="button"
              onClick={onBackToScore}
              className="min-h-[36px] px-3.5 py-1 rounded-lg bg-white text-[#184285] hover:bg-[#EFF6FF] text-xs font-bold cursor-pointer shrink-0"
            >
              Done
            </button>
          ) : (
            <span className="w-10 sm:w-14 shrink-0" />
          )}
        </div>

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-white">
              {match.config.title}
            </h1>
            <p className="text-xs text-[#9BD2E9] mt-0.5">
              {match.config.venue} · {match.resultText}
            </p>
            {brandSettings.tournamentSubtitle && (
              <p className="text-[11px] text-white/75 mt-0.5">
                {brandSettings.tournamentSubtitle}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePng(false)}
              className="min-h-[38px] px-3 py-1.5 bg-[#0095D9] hover:bg-[#256BB2] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Image className="w-3.5 h-3.5" />
              PNG Card
            </button>
            <button
              type="button"
              onClick={() => void handlePng(true)}
              className="min-h-[38px] px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[#9BD2E9]" />
              Share
            </button>
            <button
              type="button"
              onClick={async () => {
                await downloadMatchSummaryPdf(match, editorial, brandSettings);
                setExportNotice(
                  `Downloaded branded Match Summary Report (.pdf · ${brandSettings.exportTheme}).`
                );
              }}
              className="min-h-[38px] px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-amber-300" />
              PDF Report
            </button>
            <button
              type="button"
              onClick={() => {
                exportMatchScorecardCsv(match, events, brandSettings);
                setExportNotice('Downloaded Full Scorecard (.csv).');
              }}
              className="min-h-[38px] px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#9BD2E9]" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                exportMatchScorecardJson(match, events, editorial, brandSettings);
                setExportNotice('Downloaded Scorecard & Events (.json).');
              }}
              className="min-h-[38px] px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#9BD2E9]" />
              JSON
            </button>
            <button
              type="button"
              onClick={onOpenBrandSettings}
              className="min-h-[38px] px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5 text-[#9BD2E9]" />
              Theme ({brandSettings.exportTheme === 'dark' ? 'Dark' : 'Light'})
            </button>
            {onOpenBroadcastSync && (
              <button
                type="button"
                onClick={onOpenBroadcastSync}
                className="min-h-[38px] px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5 text-[#9BD2E9]" />
                OBS Sync
              </button>
            )}
            <button
              type="button"
              onClick={onOpenBackup}
              className="min-h-[38px] px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#9BD2E9]" />
              Backup
            </button>
          </div>
        </div>
      </div>

      {exportNotice && (
        <div className="px-4 py-2.5 bg-[#EFF6FF] border border-[#0095D9]/40 rounded-xl text-xs text-[#184285] font-medium flex items-center justify-between">
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="text-[11px] font-bold text-[#184285] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Innings Switcher Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-white border border-[#E2E8F0] rounded-xl overflow-x-auto self-start max-w-full shadow-xs">
        {[1, 2, ...match.inningsOrder.filter((n) => n > 2)].map((n) => {
          const st = match.inningsMap[n];
          const active = inn.inningsNumber === n;
          const teamName = st
            ? st.battingTeam.shortCode
            : n === 1
              ? match.config.battingFirstTeamId === match.config.teamA.id
                ? match.config.teamA.shortCode
                : match.config.teamB.shortCode
              : match.config.battingFirstTeamId === match.config.teamA.id
                ? match.config.teamB.shortCode
                : match.config.teamA.shortCode;
          const label =
            n === 1
              ? `1st Innings · ${teamName}`
              : n === 2
                ? `2nd Innings · ${teamName}`
                : `SO ${Math.ceil((n - 2) / 2)} · ${teamName}`;
          const exists = Boolean(st);
          return (
            <button
              key={n}
              type="button"
              disabled={!exists}
              onClick={() => exists && setSelectedInnings(n)}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                active
                  ? 'bg-[#184285] text-white'
                  : 'text-[#475569] hover:text-[#184285] hover:bg-[#F4F6F9]'
              }`}
            >
              {label}
              {st ? ` (${st.runs}/${st.wickets})` : ' (Yet to bat)'}
            </button>
          );
        })}
      </div>

      {/* Scoresheet KPI Strip: OVERS / RUNS / WICKETS + CLOSE INNINGS */}
      <div className="scoresheet-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6 sm:gap-10">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              OVERS
            </div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-[#1E293B]">
              {inn.oversDisplay}
              <span className="text-xs font-semibold text-[#64748B] ml-1">
                / {inn.totalOversAllowed}
              </span>
            </div>
          </div>
          <div className="h-9 w-px bg-[#E2E8F0]" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              RUNS
            </div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-[#184285]">
              {inn.runs}
            </div>
          </div>
          <div className="h-9 w-px bg-[#E2E8F0]" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              WICKETS
            </div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-[#E14B5A]">
              {inn.wickets}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {inn.isDlsApplied && (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-[11px] font-mono font-bold text-amber-800">
              DLS Target {inn.target} ({inn.totalOversAllowed} ov)
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-[#F4F6F9] border border-[#E2E8F0] text-[11px] font-mono tabular-nums font-bold text-[#475569]">
            CRR {inn.currentRunRate.toFixed(2)}
            {inn.requiredRunRate !== null ? ` · RRR ${inn.requiredRunRate.toFixed(2)}` : ''}
          </span>
          {onCloseInnings && !inn.isComplete && (
            <button
              type="button"
              onClick={() => {
                setCloseReason('declared');
                setCloseNote('');
                setShowCloseInningsModal(true);
              }}
              className="min-h-[38px] px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              CLOSE INNINGS
            </button>
          )}
        </div>
      </div>

      {/* Batting Table */}
      <div className="scoresheet-card overflow-hidden">
        <div className="px-5 py-3.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#1E293B] uppercase tracking-wide">
            {inn.battingTeam.name} Batting
          </h2>
          <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-[#184285]">
            {inn.runs}/{inn.wickets}{' '}
            <span className="text-xs font-semibold text-[#64748B]">
              ({inn.oversDisplay} ov)
            </span>
          </span>
        </div>

        <div className="max-h-[480px] overflow-auto modal-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                <th className="py-2.5 pl-4 sm:pl-5 text-left font-bold">Batter</th>
                <th className="py-2.5 px-3 text-left font-bold">Dismissal</th>
                <th className="py-2.5 px-2.5 text-right font-bold">R</th>
                <th className="py-2.5 px-2.5 text-right font-bold">B</th>
                <th className="py-2.5 px-2.5 text-right font-bold">4s</th>
                <th className="py-2.5 px-2.5 text-right font-bold">6s</th>
                <th className="py-2.5 px-2.5 text-right font-bold">MINS</th>
                <th className="py-2.5 pr-4 sm:pr-5 text-right font-bold">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {batted.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[#64748B]">
                    <div className="inline-flex flex-col items-center gap-2.5">
                      <SahirEmblem className="w-7 h-7 opacity-40" />
                      <span>No deliveries bowled in this innings yet.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                batted.map((b) => (
                  <tr
                    key={b.playerId}
                    className="odd:bg-white even:bg-[#F8FAFC]/70 hover:bg-[#EFF6FF]/60 transition-colors"
                  >
                    <td className="py-3 pl-5 font-semibold text-[#1E293B] whitespace-nowrap">
                      {b.player.name}
                      <span className="text-xs font-mono text-[#64748B]">
                        {getPlayerRoleTags(inn.battingTeam, b.playerId)}
                      </span>
                      {b.isAtCrease && (
                        <span className="ml-1 text-[#0095D9] font-extrabold">
                          {b.isOnStrike ? '*' : ''}
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-3 px-3 text-xs ${
                        b.status === 'out'
                          ? 'text-[#64748B]'
                          : b.status === 'retired_hurt'
                            ? 'text-amber-700 font-semibold'
                            : 'text-[#0095D9] font-semibold'
                      }`}
                    >
                      {b.dismissalText}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums font-extrabold text-[#1E293B]">
                      {b.runs}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                      {b.balls}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                      {b.fours}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#475569]">
                      {b.sixes}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#64748B]">
                      {b.minutes ?? 0}
                    </td>
                    <td className="py-3 pr-4 sm:pr-5 text-right font-mono tabular-nums text-[#475569]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Extras, Penalty runs, Total */}
        <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] bg-[#F8FAFC] text-xs">
          <div className="px-5 py-2.5 flex items-center justify-between gap-4">
            <span className="font-semibold text-[#475569]">
              Extras{' '}
              <span className="font-mono tabular-nums font-normal text-[#64748B]">
                (nb {inn.extras.noballs}, wd {inn.extras.wides}, b {inn.extras.byes}, lb {inn.extras.legbyes})
              </span>
            </span>
            <span className="font-mono tabular-nums font-bold text-[#1E293B]">
              {inn.extras.wides + inn.extras.noballs + inn.extras.byes + inn.extras.legbyes}
            </span>
          </div>
          <div className="px-5 py-2.5 flex items-center justify-between gap-4">
            <span className="font-semibold text-[#475569]">Penalty runs</span>
            <span className="font-mono tabular-nums font-bold text-[#1E293B]">
              {inn.extras.penalty}
            </span>
          </div>
          <div className="px-5 py-3 bg-[#ECEFF3] flex items-center justify-between gap-4">
            <span className="font-bold text-[#1E293B]">
              Total{' '}
              <span className="font-mono tabular-nums font-medium text-[#475569]">
                ({inn.oversDisplay} ov · CRR {inn.currentRunRate.toFixed(2)})
              </span>
            </span>
            <span className="font-mono tabular-nums text-sm font-extrabold text-[#184285]">
              {inn.runs}/{inn.wickets}
            </span>
          </div>
        </div>

        {didNotBat.length > 0 && (
          <div className="px-5 py-3 border-t border-[#E2E8F0] bg-white text-xs text-[#64748B]">
            <span className="font-bold text-[#475569]">Yet to bat:</span>{' '}
            {didNotBat
              .map((p) => `${p.player.shortName}${getPlayerRoleTags(inn.battingTeam, p.playerId)}`)
              .join(', ')}
          </div>
        )}
      </div>

      {/* Bowling Table */}
      <div className="scoresheet-card overflow-hidden">
        <div className="px-5 py-3.5 bg-[#ECEFF3] border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#1E293B] uppercase tracking-wide">
            {inn.bowlingTeam.name} Bowling
          </h2>
          <span className="text-xs font-semibold text-[#64748B]">
            Max {inn.maxOversPerBowler} overs / bowler
          </span>
        </div>
        <div className="max-h-[460px] overflow-auto modal-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                <th className="py-2.5 pl-5 text-left font-bold">Bowler</th>
                <th className="py-2.5 px-3 text-right font-bold">O</th>
                <th className="py-2.5 px-3 text-right font-bold">M</th>
                <th className="py-2.5 px-3 text-right font-bold">R</th>
                <th className="py-2.5 px-3 text-right font-bold">W</th>
                <th className="py-2.5 px-3 text-right font-bold">Econ</th>
                <th className="py-2.5 px-3 text-right font-bold">Dots</th>
                <th className="py-2.5 px-3 text-right font-bold">Wd</th>
                <th className="py-2.5 pr-5 text-right font-bold">NB</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums divide-y divide-[#E2E8F0]">
              {bowled.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 font-sans text-center text-xs text-[#64748B]">
                    <div className="inline-flex flex-col items-center gap-2.5">
                      <SahirEmblem className="w-7 h-7 opacity-40" />
                      <span>No deliveries bowled in this innings yet.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                bowled.map((bw) => (
                  <tr
                    key={bw.playerId}
                    className="odd:bg-white even:bg-[#F8FAFC]/70 hover:bg-[#EFF6FF]/60 transition-colors"
                  >
                    <td className="py-3 pl-5 font-sans font-semibold text-[#1E293B] whitespace-nowrap">
                      {bw.player.name}
                      <span className="text-xs font-mono text-[#64748B]">
                        {getPlayerRoleTags(inn.bowlingTeam, bw.playerId)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-[#1E293B] font-semibold">
                      {bw.oversDisplay}
                    </td>
                    <td className="py-3 px-3 text-right text-[#64748B]">{bw.maidens}</td>
                    <td className="py-3 px-3 text-right text-[#475569]">{bw.runsConceded}</td>
                    <td className="py-3 px-3 text-right font-extrabold text-[#184285]">
                      {bw.wickets}
                    </td>
                    <td className="py-3 px-3 text-right text-[#475569]">
                      {bw.economy.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#64748B]">{bw.dots}</td>
                    <td className="py-3 px-3 text-right text-[#64748B]">{bw.wides}</td>
                    <td className="py-3 pr-5 text-right text-[#64748B]">{bw.noballs}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fall of Wickets & Partnerships */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="scoresheet-card overflow-hidden">
          <div className="px-5 py-3.5 bg-[#ECEFF3] border-b border-[#E2E8F0]">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#1E293B] uppercase tracking-wide">
              Fall of Wickets
            </h2>
          </div>
          {inn.fallOfWickets.length === 0 ? (
            <div className="px-5 py-10 text-xs text-[#64748B] text-center flex flex-col items-center gap-2.5">
              <SahirEmblem className="w-7 h-7 opacity-40" />
              <span>No wickets have fallen yet.</span>
            </div>
          ) : (
            <>
              <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#1E293B]">
                {inn.fallOfWickets.map((fow, idx) => (
                  <span key={`fow_inline_${fow.eventId}`} className="font-mono tabular-nums">
                    <strong className="text-[#E14B5A]">
                      {fow.wicketNumber}-{fow.score}
                    </strong>{' '}
                    <span className="font-sans font-medium text-[#475569]">
                      ({fow.dismissedPlayerName}, {fow.oversDisplay} ov)
                    </span>
                    {idx < inn.fallOfWickets.length - 1 ? ',' : ''}
                  </span>
                ))}
              </div>
              <div className="max-h-[360px] overflow-auto">
                <table className="w-full text-xs">
                <thead>
                  <tr className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-2.5 pl-5 text-left font-bold">Wkt</th>
                    <th className="py-2.5 px-2 text-right font-bold">Score</th>
                    <th className="py-2.5 px-2 text-right font-bold">Over</th>
                    <th className="py-2.5 px-3 text-left font-bold">Batter</th>
                    <th className="py-2.5 pr-5 text-left font-bold">Dismissal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {inn.fallOfWickets.map((fow) => (
                    <tr
                      key={fow.eventId}
                      className="odd:bg-white even:bg-[#F8FAFC]/70 hover:bg-[#EFF6FF]/60 transition-colors"
                    >
                      <td className="py-2.5 pl-5 font-mono tabular-nums font-extrabold text-[#E14B5A]">
                        {fow.wicketNumber}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#1E293B]">
                        {fow.score}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#64748B]">
                        {fow.oversDisplay}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#1E293B]">
                        {fow.dismissedPlayerName}
                      </td>
                      <td className="py-2.5 pr-5 text-[#64748B]">{fow.dismissalText}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>

        <div className="scoresheet-card overflow-hidden">
          <div className="px-5 py-3.5 bg-[#ECEFF3] border-b border-[#E2E8F0]">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#1E293B] uppercase tracking-wide">
              Partnerships
            </h2>
          </div>
          {inn.partnerships.length === 0 ? (
            <div className="px-5 py-10 text-xs text-[#64748B] text-center flex flex-col items-center gap-2.5">
              <SahirEmblem className="w-7 h-7 opacity-40" />
              <span>No partnerships recorded yet.</span>
            </div>
          ) : (
            <div className="p-5 flex flex-col gap-3.5">
              {inn.partnerships.map((p) => {
                const widthPct = Math.max(4, Math.round((p.runs / maxPartnershipRuns) * 100));
                return (
                  <div key={p.id} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1E293B]">
                        {p.wicketNumber}. {p.batter1Name} ({p.batter1Runs}) &amp; {p.batter2Name} ({p.batter2Runs})
                        {p.isActive && (
                          <span className="ml-1.5 text-[11px] font-bold text-[#0095D9]">
                            Active
                          </span>
                        )}
                      </span>
                      <span className="font-mono tabular-nums font-extrabold text-[#184285]">
                        {p.runs} ({p.balls})
                      </span>
                    </div>
                    <div className="h-2 bg-[#ECEFF3] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          p.isActive ? 'bg-[#0095D9]' : 'bg-[#184285]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Match Actions Strip: END MATCH / NEXT INNINGS */}
      {(onEndMatch || onStartNextInnings || onStartSuperOver) && (
        <div className="scoresheet-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#475569] font-medium">
            {match.resultText}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onEndMatch &&
              match.status !== 'completed' &&
              match.status !== 'no_result' && (
                <button
                  type="button"
                  onClick={() => {
                    setEndOutcome('no_result');
                    setEndWinnerId(match.config.teamA.id);
                    setEndReason('');
                    setShowEndMatchModal(true);
                  }}
                  className="min-h-[40px] px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[#E14B5A] text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  END MATCH
                </button>
              )}

            {onStartNextInnings &&
              (match.canStartSecondInnings || match.status === 'super_over_break') && (
                <button
                  type="button"
                  onClick={onStartNextInnings}
                  className="min-h-[40px] px-4 py-2 bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5 text-[#9BD2E9]" />
                  {match.status === 'super_over_break'
                    ? 'START SUPER OVER CHASE'
                    : 'NEXT INNINGS'}
                </button>
              )}

            {onStartSuperOver && match.canStartSuperOver && (
              <button
                type="button"
                onClick={onStartSuperOver}
                className="min-h-[40px] px-4 py-2 bg-[#E14B5A] hover:bg-[#DC2626] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5" />
                START SUPER OVER
              </button>
            )}
          </div>
        </div>
      )}

      {/* Gemini Post-Match Editorial & Player of the Match */}
      <PostMatchEditorialCard
        match={match}
        editorial={editorial}
        onSaveEditorial={onSaveEditorial}
      />

      {/* Wagon Wheel Analytics (shown when enabled in Match Settings or when shot data exists) */}
      {((appSettings?.showWagonWheels ?? true) ||
        events.some((e) => Boolean(e.shotZone))) && (
        <WagonWheelAnalytics
          match={match}
          events={events}
          onOpenSettings={onOpenMatchSettings}
        />
      )}

      {/* Interactive Match Analytics Charts (Worm, Manhattan, Run Rate Trend) */}
      <MatchAnalyticsCharts match={match} />

      {/* Close Innings Modal */}
      {showCloseInningsModal && onCloseInnings && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Close {inn.battingTeam.shortCode} Innings?
              </h3>
              <button
                type="button"
                onClick={() => setShowCloseInningsModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <p className="text-xs text-[#475569]">
                Current score:{' '}
                <strong className="font-mono text-[#1E293B]">
                  {inn.runs}/{inn.wickets} ({inn.oversDisplay} ov)
                </strong>
                . Select reason to close this innings early (undoable).
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['declared', 'Declared'],
                    ['forfeited', 'Forfeited'],
                    ['abandoned', 'Abandoned'],
                  ] as const
                ).map(([reason, label]) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setCloseReason(reason)}
                    className={`min-h-[40px] px-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                      closeReason === reason
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Optional note (e.g. declared by captain)"
                value={closeNote}
                onChange={(e) => setCloseNote(e.target.value)}
                className="h-10 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCloseInningsModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCloseInningsModal(false);
                    onCloseInnings(
                      inn.inningsNumber,
                      closeReason,
                      closeNote.trim() || undefined
                    );
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-amber-600 rounded-lg hover:bg-amber-700 cursor-pointer"
                >
                  Confirm Close Innings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* End Match Modal */}
      {showEndMatchModal && onEndMatch && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
            <div className="shrink-0 px-5 py-3.5 bg-[#E14B5A] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                End or Abandon Match?
              </h3>
              <button
                type="button"
                onClick={() => setShowEndMatchModal(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEndOutcome('no_result')}
                  className={`min-h-[42px] px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    endOutcome === 'no_result'
                      ? 'bg-[#184285] text-white border-[#184285]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                  }`}
                >
                  No Result / Rain
                </button>
                <button
                  type="button"
                  onClick={() => setEndOutcome('winner')}
                  className={`min-h-[42px] px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    endOutcome === 'winner'
                      ? 'bg-[#184285] text-white border-[#184285]'
                      : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
                  }`}
                >
                  Award Winner
                </button>
              </div>
              {endOutcome === 'winner' && (
                <select
                  value={endWinnerId}
                  onChange={(e) => setEndWinnerId(e.target.value)}
                  className="h-10 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
                >
                  <option value={match.config.teamA.id}>{match.config.teamA.name}</option>
                  <option value={match.config.teamB.id}>{match.config.teamB.name}</option>
                </select>
              )}
              <input
                type="text"
                placeholder={
                  endOutcome === 'no_result'
                    ? 'Reason (e.g. Rain / wet outfield)'
                    : 'Result summary (e.g. Awarded by DLS par score)'
                }
                value={endReason}
                onChange={(e) => setEndReason(e.target.value)}
                className="h-10 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#1E293B]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEndMatchModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F6F9] border border-[#CBD5E1] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEndMatchModal(false);
                    onEndMatch(
                      endOutcome,
                      endOutcome === 'winner' ? endWinnerId : null,
                      endReason.trim() || undefined
                    );
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#E14B5A] rounded-lg hover:bg-[#DC2626] cursor-pointer"
                >
                  Confirm End Match
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
