import React, { useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  Flame,
  LayoutTemplate,
  Play,
  Radio,
  RefreshCw,
  Tv,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ComputedMatchState } from '../engine/types';
import {
  BroadcastPayload,
  BroadcastSyncConfig,
  buildDefaultRelayUrl,
  buildObsOverlayUrl,
  exportBroadcastPayloadJson,
  ObsGraphicMode,
  ObsGraphTab,
  parseBroadcastJsonInput,
  RelayConnectionStatus,
} from '../services/broadcastSync';

interface BroadcastSyncModalProps {
  match: ComputedMatchState;
  syncConfig: BroadcastSyncConfig;
  wsStatus: RelayConnectionStatus;
  wsPeers: number;
  lastPushedAt: string | null;
  demoActive: boolean;
  currentPayload: BroadcastPayload;
  onUpdateSyncConfig: (patch: Partial<BroadcastSyncConfig>) => void;
  onPushNow: () => void;
  onSendTestUpdate: () => void;
  onToggleDemo: () => void;
  onTriggerTestStinger: (type: 'FOUR' | 'SIX' | 'WICKET') => void;
  onImportBroadcastPayload: (payload: BroadcastPayload) => void;
  onClose: () => void;
}

export const BroadcastSyncModal: React.FC<BroadcastSyncModalProps> = ({
  match,
  syncConfig,
  wsStatus,
  wsPeers,
  lastPushedAt,
  demoActive,
  currentPayload,
  onUpdateSyncConfig,
  onPushNow,
  onSendTestUpdate,
  onToggleDemo,
  onTriggerTestStinger,
  onImportBroadcastPayload,
  onClose,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [includeWsInUrl, setIncludeWsInUrl] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const channelId = match.config.matchId || 'live';
  const activeRoom = syncConfig.room.trim() || channelId || 'live';

  const obsUrl = buildObsOverlayUrl({
    room: activeRoom,
    matchId: demoActive ? 'obs_demo_match' : channelId,
    mode: syncConfig.graphicMode,
    graphTab: syncConfig.graphTab,
    innings: syncConfig.scorecardInnings,
    wsUrl: syncConfig.wsUrl,
    includeWs: includeWsInUrl,
    demo: demoActive,
  });

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(obsUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setError('Clipboard access blocked. Copy the URL directly from the box.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBroadcastJsonInput(text);
      if (!parsed) {
        setError('Invalid broadcast JSON file. Expected an OverLog Broadcast or Scorecard JSON.');
      } else {
        onImportBroadcastPayload(parsed);
        setFeedback(`Loaded "${parsed.config.title}" and pushed to OBS overlay.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const inn = match.activeInnings;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="OBS Studio Broadcast Sync"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl bg-[#F4F6F9] border border-[#E2E8F0] shadow-2xl max-h-[92dvh] flex flex-col min-h-0 overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 bg-[#184285] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Tv className="w-5 h-5 text-[#9BD2E9]" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                OBS Broadcast Overlay &amp; Live Sync
              </h2>
              <p className="text-[11px] text-[#9BD2E9] truncate">
                Transparent 1920×1080 Browser Source · {match.config.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Broadcast Sync"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-4 sm:p-5 flex flex-col gap-4">
          {feedback && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {feedback}
            </div>
          )}
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {/* Section 1: OBS Browser Source URL */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#1E293B]">
                  1. OBS Browser Source URL
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Add a Browser Source in OBS Studio (1920×1080, transparent background) and paste this URL.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleDemo}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    demoActive
                      ? 'bg-[#0095D9] text-white border-[#0095D9]'
                      : 'bg-[#EFF6FF] text-[#184285] border-[#BFDBFE] hover:bg-[#DBEAFE]'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  {demoActive ? 'Demo Ticker Active' : 'Demo / Test Ticker'}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                readOnly
                value={obsUrl}
                aria-label="OBS Browser Source URL"
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] font-mono text-xs text-[#1E293B] select-all"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#9BD2E9]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy URL
                    </>
                  )}
                </button>
                <a
                  href={obsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#F4F6F9] hover:bg-[#ECEFF3] border border-[#CBD5E1] text-[#1E293B] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#0095D9]" />
                  Preview
                </a>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer self-start">
              <input
                type="checkbox"
                checked={includeWsInUrl}
                onChange={(e) => setIncludeWsInUrl(e.target.checked)}
                className="rounded border-[#CBD5E1] text-[#184285]"
              />
              Include WebSocket relay parameter in OBS URL (recommended when OBS runs outside this browser)
            </label>
          </section>

          {/* Section 2: Broadcast Graphic Layout & Stinger Controls */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#1E293B]">
                  2. Live Graphic State &amp; Stingers
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Switch what is currently visible on the OBS broadcast layer.
                </p>
              </div>
              <span className="font-mono tabular-nums text-[11px] font-semibold text-[#184285]">
                {demoActive
                  ? 'Demo: SFL vs MTR'
                  : `${inn.battingTeam.shortCode} ${inn.runs}/${inn.wickets} (${inn.oversDisplay})`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'lower-third', label: 'Lower-Third', Icon: LayoutTemplate },
                  { id: 'scorecard', label: 'Scorecard', Icon: ClipboardList },
                  { id: 'graphs', label: 'Graphs', Icon: BarChart3 },
                  { id: 'hidden', label: 'Hide Overlay', Icon: EyeOff },
                ] as { id: ObsGraphicMode; label: string; Icon: React.ComponentType<{ className?: string }> }[]
              ).map(({ id, label, Icon }) => {
                const active = syncConfig.graphicMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateSyncConfig({ graphicMode: id })}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#184285] text-white border-[#184285]'
                        : 'bg-[#F8FAFC] text-[#1E293B] border-[#E2E8F0] hover:border-[#0095D9]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#9BD2E9]' : 'text-[#64748B]'}`} />
                    {label}
                  </button>
                );
              })}
            </div>

            {syncConfig.graphicMode === 'graphs' && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-xs font-semibold text-[#475569]">Active Chart:</span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-[#E2E8F0] rounded-lg">
                  {(
                    [
                      { id: 'worm', label: 'Worm Graph' },
                      { id: 'manhattan', label: 'Manhattan (RPO)' },
                      { id: 'wagon', label: 'Wagon Wheel' },
                    ] as { id: ObsGraphTab; label: string }[]
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onUpdateSyncConfig({ graphTab: g.id })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        syncConfig.graphTab === g.id
                          ? 'bg-[#0095D9] text-white'
                          : 'text-[#475569] hover:text-[#184285]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {syncConfig.graphicMode === 'scorecard' && match.inningsOrder.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-xs font-semibold text-[#475569]">Scorecard Innings:</span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-[#E2E8F0] rounded-lg">
                  {match.inningsOrder.map((n) => {
                    const innItem = match.inningsMap[n];
                    if (!innItem) return null;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onUpdateSyncConfig({ scorecardInnings: n })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          syncConfig.scorecardInnings === n
                            ? 'bg-[#0095D9] text-white'
                            : 'text-[#475569] hover:text-[#184285]'
                        }`}
                      >
                        {innItem.battingTeam.shortCode} ({innItem.runs}/{innItem.wickets})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Stinger Preview Triggers */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#475569]">
                <Flame className="w-4 h-4 text-[#0095D9]" />
                <span>Test Event Stingers:</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTriggerTestStinger('FOUR')}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  FOUR!
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerTestStinger('SIX')}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold cursor-pointer"
                >
                  SIX!
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerTestStinger('WICKET')}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#E14B5A] hover:bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                >
                  WICKET!
                </button>
              </div>
            </div>
          </section>

          {/* Section 3: Free Live Relay Connection & Auto-Push */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#1E293B]">
                  3. Live WebSocket Relay &amp; Local Sync
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Pushes <code className="font-mono text-[10px]">{'{ type: "state", room, payload }'}</code> on every ball, edit, undo, or layout change, with BroadcastChannel &amp; storage fallback.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                  wsStatus === 'connected'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : wsStatus === 'connecting'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {wsStatus === 'connected' ? (
                  <>
                    <Wifi className="w-3.5 h-3.5" />
                    Connected{wsPeers > 1 ? ` · ${wsPeers} clients` : ''}
                  </>
                ) : wsStatus === 'connecting' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Connecting…
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5" />
                    Disconnected
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-8 flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#475569]">
                  WebSocket Relay URL (<span className="font-mono">ws://</span> or <span className="font-mono">wss://</span>)
                </label>
                <input
                  type="text"
                  value={syncConfig.wsUrl}
                  onChange={(e) => onUpdateSyncConfig({ wsUrl: e.target.value })}
                  placeholder="ws://localhost:3000/ws/broadcast?room=live"
                  aria-label="WebSocket relay URL"
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#CBD5E1] font-mono text-xs text-[#1E293B]"
                />
              </div>
              <div className="sm:col-span-4 flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#475569]">
                  Room ID
                </label>
                <input
                  type="text"
                  value={syncConfig.room}
                  onChange={(e) => onUpdateSyncConfig({ room: e.target.value })}
                  placeholder="live"
                  aria-label="Broadcast Room ID"
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#CBD5E1] font-mono text-xs text-[#1E293B]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSyncConfig({ wsUrl: buildDefaultRelayUrl(activeRoom) })
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Use Built-in Relay
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSyncConfig({ wsEnabled: !syncConfig.wsEnabled })
                  }
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    syncConfig.wsEnabled
                      ? 'bg-[#E14B5A] hover:bg-[#DC2626] text-white'
                      : 'bg-[#0095D9] hover:bg-[#0284C7] text-white'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  {syncConfig.wsEnabled ? 'Disconnect' : 'Connect Relay'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSendTestUpdate();
                    setFeedback(
                      `Test state update sent to room "${activeRoom}" (${
                        wsStatus === 'connected' ? 'WebSocket + Local' : 'Local BroadcastChannel'
                      }).`
                    );
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[#184285] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[#0095D9]" />
                  Send Test Update
                </button>
                <button
                  type="button"
                  onClick={onPushNow}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#184285] hover:bg-[#256BB2] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Push State Now
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1E293B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncConfig.autoPush}
                    onChange={(e) =>
                      onUpdateSyncConfig({ autoPush: e.target.checked })
                    }
                    className="rounded border-[#CBD5E1] text-[#184285]"
                  />
                  Auto-push on every ball
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1E293B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncConfig.autoStingers}
                    onChange={(e) =>
                      onUpdateSyncConfig({ autoStingers: e.target.checked })
                    }
                    className="rounded border-[#CBD5E1] text-[#184285]"
                  />
                  Auto 4/6/Wicket stingers
                </label>
              </div>

              <div className="text-[11px] font-mono tabular-nums text-[#475569]">
                <span className="font-semibold text-[#1E293B]">Last Sent:</span>{' '}
                {lastPushedAt
                  ? new Date(lastPushedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })
                  : 'Not sent yet'}
              </div>
            </div>
          </section>

          {/* Section 4: Zero-Internet JSON Fallback */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#1E293B]">
                4. Offline JSON State Export / Load
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Zero-internet fallback: export or load a broadcast state snapshot file directly.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportBroadcastPayloadJson(currentPayload);
                  setFeedback('Exported broadcast snapshot JSON.');
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] text-xs font-semibold text-[#1E293B] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#184285]" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#0095D9]/50 bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-semibold text-[#184285] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#0095D9]" />
                Load JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
