import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Database,
  Minus,
  Palette,
  Plus,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  buildDefaultCustomPowerplays,
  FORMAT_TEMPLATES,
  suggestMaxOversPerBowler,
} from '../engine/formats';
import {
  CatchRuleVersion,
  MatchConfig,
  MatchFormat,
  MatchRulesSettings,
} from '../engine/types';
import {
  AppScoringSettings,
  loadAppSettings,
} from '../services/appSettings';
import { SyncState } from '../services/offlineStorage';
import { PWAInstallButton } from './PWAInstallButton';

interface MatchSetupModalProps {
  config: MatchConfig;
  appSettings?: AppScoringSettings;
  syncState?: SyncState;
  onUpdateAppSettings?: (next: AppScoringSettings) => void;
  onOpenBrandSettings?: () => void;
  onOpenBackup?: () => void;
  onDeleteMatch?: () => void;
  onClose: () => void;
  onApplyConfig: (config: MatchConfig) => void;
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

const StepperControl: React.FC<{
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}> = ({ value, min, max, disabled, onChange }) => (
  <div className="flex items-center gap-2 shrink-0">
    <button
      type="button"
      disabled={disabled || value <= min}
      onClick={() => onChange(Math.max(min, value - 1))}
      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] disabled:opacity-35 flex items-center justify-center text-[#1E293B] cursor-pointer"
    >
      <Minus className="w-3.5 h-3.5" />
    </button>
    <span className="w-8 text-center font-mono tabular-nums text-sm font-bold text-[#184285]">
      {value}
    </span>
    <button
      type="button"
      disabled={disabled || value >= max}
      onClick={() => onChange(Math.min(max, value + 1))}
      className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] disabled:opacity-35 flex items-center justify-center text-[#1E293B] cursor-pointer"
    >
      <Plus className="w-3.5 h-3.5" />
    </button>
  </div>
);

export const MatchSetupModal: React.FC<MatchSetupModalProps> = ({
  config,
  appSettings: propAppSettings,
  syncState,
  onUpdateAppSettings,
  onOpenBrandSettings,
  onOpenBackup,
  onDeleteMatch,
  onClose,
  onApplyConfig,
}) => {
  const [localAppSettings, setLocalAppSettings] = useState<AppScoringSettings>(
    () => propAppSettings ?? loadAppSettings()
  );

  const [title, setTitle] = useState(config.title);
  const [venue, setVenue] = useState(config.venue);
  const [format, setFormat] = useState<MatchFormat>(config.format);
  const [totalOvers, setTotalOvers] = useState<number>(config.totalOvers);
  const [maxOversPerBowler, setMaxOversPerBowler] = useState<number>(
    config.maxOversPerBowler
  );
  const [battingFirstTeamId, setBattingFirstTeamId] = useState<string>(
    config.battingFirstTeamId
  );
  const [catchRuleVersion, setCatchRuleVersion] = useState<CatchRuleVersion>(
    config.catchRuleVersion
  );

  const [rules, setRules] = useState<Required<MatchRulesSettings>>({
    superOverEnabled: config.rules?.superOverEnabled ?? true,
    wideValue: config.rules?.wideValue ?? 1,
    wideFinalOverValue: config.rules?.wideFinalOverValue ?? 1,
    noballValue: config.rules?.noballValue ?? 1,
    noballFinalOverValue: config.rules?.noballFinalOverValue ?? 1,
    rebowlWides: config.rules?.rebowlWides ?? true,
    rebowlNoballs: config.rules?.rebowlNoballs ?? true,
  });

  const [dlsEnabled, setDlsEnabled] = useState<boolean>(config.dlsOverride.enabled);
  const [revisedOvers, setRevisedOvers] = useState<number>(
    config.dlsOverride.revisedOvers
  );
  const [revisedTarget, setRevisedTarget] = useState<number>(
    config.dlsOverride.targetRuns ?? config.dlsOverride.revisedTarget
  );
  const [dlsNote, setDlsNote] = useState<string>(config.dlsOverride.note ?? '');

  const handleFormatPick = (next: MatchFormat) => {
    setFormat(next);
    const tpl = FORMAT_TEMPLATES[next];
    setTotalOvers(tpl.totalOvers);
    setMaxOversPerBowler(tpl.maxOversPerBowler);
  };

  const handleSave = () => {
    const safeOvers = Math.max(1, Math.min(100, totalOvers));
    const safeMaxBowler = Math.max(1, Math.min(safeOvers, maxOversPerBowler));
    const powerplays =
      format === 'CUSTOM'
        ? buildDefaultCustomPowerplays(safeOvers)
        : FORMAT_TEMPLATES[format].powerplays.map((p) => ({ ...p }));

    const safeDlsOvers = Math.max(1, Math.min(safeOvers, revisedOvers));
    const safeDlsTarget = Math.max(1, revisedTarget);

    if (onUpdateAppSettings) {
      onUpdateAppSettings(localAppSettings);
    }

    onApplyConfig({
      ...config,
      title: title.trim() || config.title,
      venue: venue.trim() || config.venue,
      format,
      totalOvers: safeOvers,
      maxOversPerBowler: safeMaxBowler,
      powerplays,
      battingFirstTeamId,
      catchRuleVersion,
      rules,
      dlsOverride: {
        enabled: dlsEnabled,
        revisedOvers: safeDlsOvers,
        revisedTarget: safeDlsTarget,
        targetRuns: safeDlsTarget,
        note: dlsNote,
      },
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Match & App Settings"
    >
      <div className="bg-[#F4F6F9] border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl max-w-xl w-full overflow-hidden flex flex-col max-h-[88dvh] min-h-0 shadow-2xl">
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
              Match Settings
            </h2>
            <p className="text-[11px] text-[#9BD2E9] leading-none mt-0.5">
              Scoring Preferences, Rules &amp; Offline Backup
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

        <div className="flex-1 min-h-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-5 overflow-y-auto modal-scroll">
          {/* Group 1: APP SETTINGS */}
          <section className="flex flex-col gap-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
              App Settings
            </h3>
            <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Confirm balls
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Prompt to verify delivery details before saving
                  </div>
                </div>
                <SwitchToggle
                  checked={localAppSettings.confirmBalls}
                  label="Confirm balls"
                  onChange={(v) =>
                    setLocalAppSettings((s) => ({ ...s, confirmBalls: v }))
                  }
                />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Show full player names
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Display complete names on batters &amp; bowlers rows
                  </div>
                </div>
                <SwitchToggle
                  checked={localAppSettings.showFullNames}
                  label="Show full player names"
                  onChange={(v) =>
                    setLocalAppSettings((s) => ({ ...s, showFullNames: v }))
                  }
                />
              </div>

              <div className="px-4 py-3 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#1E293B]">
                      Show wagon wheels
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      Open 8-zone shot selector on boundaries (4s &amp; 6s) and show analytics
                    </div>
                  </div>
                  <SwitchToggle
                    checked={localAppSettings.showWagonWheels}
                    label="Show wagon wheels"
                    onChange={(v) =>
                      setLocalAppSettings((s) => ({ ...s, showWagonWheels: v }))
                    }
                  />
                </div>

                {localAppSettings.showWagonWheels && (
                  <div className="pl-3 ml-1 border-l-2 border-[#E2E8F0] flex items-center justify-between gap-3 pt-1">
                    <div>
                      <div className="text-xs font-semibold text-[#334155]">
                        Also capture 1s, 2s &amp; 3s
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Prompt shot zone on non-boundary runs as well
                      </div>
                    </div>
                    <SwitchToggle
                      checked={localAppSettings.wagonWheelAllRuns}
                      label="Also capture 1s, 2s and 3s"
                      onChange={(v) =>
                        setLocalAppSettings((s) => ({ ...s, wagonWheelAllRuns: v }))
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Group 2: INTEGRATIONS */}
          <section className="flex flex-col gap-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
              Integrations
            </h3>
            <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    External Scoreboard
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Show compact live broadcast ticker on scoring screen
                  </div>
                </div>
                <SwitchToggle
                  checked={localAppSettings.externalScoreboard}
                  label="External Scoreboard"
                  onChange={(v) =>
                    setLocalAppSettings((s) => ({ ...s, externalScoreboard: v }))
                  }
                />
              </div>
              {onOpenBrandSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBrandSettings();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Palette className="w-4 h-4 text-[#0095D9]" />
                    <span className="text-sm font-semibold text-[#1E293B]">
                      Brand &amp; Export Theme
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              )}
              {onOpenBackup && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBackup();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Database className="w-4 h-4 text-[#184285] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#1E293B]">
                        Backup &amp; Restore Data (JSON)
                      </div>
                      <div className="text-[11px] text-[#64748B] flex items-center gap-1.5 mt-0.5">
                        {syncState?.isOnline === false ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <WifiOff className="w-3 h-3" />
                            Offline Ready · Saved on Device
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#184285] font-medium">
                            <CheckCircle2 className="w-3 h-3 text-[#0095D9]" />
                            Online · Synced (IndexedDB Active)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                </button>
              )}
              <div className="px-4 py-3 empty:hidden">
                <PWAInstallButton variant="card" />
              </div>
            </div>
          </section>

          {/* Group 3: MATCH SETTINGS */}
          <section className="flex flex-col gap-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
              Match Settings
            </h3>
            <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] overflow-hidden">
              {/* Format Pick */}
              <div className="p-3.5 flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#475569]">
                  Match Format
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['T20', 'ODI', 'CUSTOM'] as MatchFormat[]).map((f) => {
                    const tpl = FORMAT_TEMPLATES[f];
                    const active = format === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => handleFormatPick(f)}
                        className={`p-2.5 text-left rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#184285] bg-[#EFF6FF] text-[#184285]'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#0095D9]'
                        }`}
                      >
                        <div className="text-xs font-bold">{tpl.label}</div>
                        <div className="text-[10px] opacity-80 mt-0.5 leading-tight">
                          {tpl.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title & Venue */}
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#475569]">Match Title</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="h-9 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#475569]">Venue</span>
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="h-9 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  />
                </label>
              </div>

              {/* Overs per innings */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Overs per innings
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {format === 'CUSTOM'
                      ? 'Custom innings quota'
                      : `Standard ${format} overs (auto-switches to Custom if changed)`}
                  </div>
                </div>
                <StepperControl
                  value={totalOvers}
                  min={1}
                  max={100}
                  onChange={(nextOv) => {
                    setFormat('CUSTOM');
                    setTotalOvers(nextOv);
                    setMaxOversPerBowler(suggestMaxOversPerBowler(nextOv));
                  }}
                />
              </div>

              {/* Super over toggle */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Super over
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Offer Super Over tie-breaker when scores finish level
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

              {/* Max overs per bowler */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Max overs per bowler
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Per-innings quota cap before bowler rule warning
                  </div>
                </div>
                <StepperControl
                  value={maxOversPerBowler}
                  min={1}
                  max={totalOvers}
                  onChange={(nextMax) => setMaxOversPerBowler(nextMax)}
                />
              </div>

              {/* Wide / No-ball values */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[#1E293B]">
                  Wide value
                </div>
                <StepperControl
                  value={rules.wideValue}
                  min={1}
                  max={6}
                  onChange={(v) => setRules((r) => ({ ...r, wideValue: v }))}
                />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[#1E293B]">
                  Wide value (Final Over)
                </div>
                <StepperControl
                  value={rules.wideFinalOverValue}
                  min={1}
                  max={6}
                  onChange={(v) =>
                    setRules((r) => ({ ...r, wideFinalOverValue: v }))
                  }
                />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[#1E293B]">
                  No ball value
                </div>
                <StepperControl
                  value={rules.noballValue}
                  min={1}
                  max={6}
                  onChange={(v) => setRules((r) => ({ ...r, noballValue: v }))}
                />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[#1E293B]">
                  No ball value (Final Over)
                </div>
                <StepperControl
                  value={rules.noballFinalOverValue}
                  min={1}
                  max={6}
                  onChange={(v) =>
                    setRules((r) => ({ ...r, noballFinalOverValue: v }))
                  }
                />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Re-bowl NBs
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    No-balls do not consume a legal delivery in the over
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

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    Re-bowl WDs
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Wides do not consume a legal delivery in the over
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

              {/* Batting First & Catch Law */}
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#475569]">Batting First</span>
                  <select
                    value={battingFirstTeamId}
                    onChange={(e) => setBattingFirstTeamId(e.target.value)}
                    className="h-9 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    <option value={config.teamA.id}>{config.teamA.name}</option>
                    <option value={config.teamB.id}>{config.teamB.name}</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[#475569]">
                    Catch Strike-Crossing Law
                  </span>
                  <select
                    value={catchRuleVersion}
                    onChange={(e) =>
                      setCatchRuleVersion(e.target.value as CatchRuleVersion)
                    }
                    className="h-9 px-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                  >
                    <option value="modern_2022">MCC 2022+ (New batter on strike)</option>
                    <option value="legacy_pre_2022">Legacy Pre-2022 (Crossing applies)</option>
                  </select>
                </label>
              </div>
            </div>
          </section>

          {/* Group 4: DLS / REVISED TARGET */}
          <section className="flex flex-col gap-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
              DLS / Rain Target Override
            </h3>
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1E293B]">
                    DLS / Revised Target (Innings 2)
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Shortens the chase and recalculates RRR &amp; remaining balls
                  </div>
                </div>
                <SwitchToggle
                  checked={dlsEnabled}
                  label="Enable DLS Override"
                  onChange={setDlsEnabled}
                />
              </div>

              {dlsEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-3 border-t border-[#E2E8F0]">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#475569]">Revised Overs</span>
                    <input
                      type="number"
                      min={1}
                      max={totalOvers}
                      value={revisedOvers}
                      onChange={(e) =>
                        setRevisedOvers(
                          Math.max(1, parseInt(e.target.value || '1', 10))
                        )
                      }
                      className="h-9 px-2.5 font-mono tabular-nums bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#475569]">Revised Target</span>
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={revisedTarget}
                      onChange={(e) =>
                        setRevisedTarget(
                          Math.max(1, parseInt(e.target.value || '1', 10))
                        )
                      }
                      className="h-9 px-2.5 font-mono tabular-nums bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-[#475569]">Note</span>
                    <input
                      type="text"
                      placeholder="Rain delay"
                      value={dlsNote}
                      onChange={(e) => setDlsNote(e.target.value)}
                      className="h-9 px-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#1E293B]"
                    />
                  </label>
                </div>
              )}
            </div>
          </section>

          {onDeleteMatch && (
            <section className="flex flex-col gap-1.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                Danger Zone
              </h3>
              <div className="bg-white border border-[#FECACA] rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#991B1B]">
                    Delete Match
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Remove this match record and its ball-by-ball event log
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeleteMatch();
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Match
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
