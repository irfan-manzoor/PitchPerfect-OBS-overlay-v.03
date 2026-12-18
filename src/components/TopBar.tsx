import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  FileText,
  FlaskConical,
  HardDrive,
  Home,
  MoreVertical,
  Palette,
  Radio,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Trophy,
  Tv,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandSettings } from '../services/brandSettings';
import { SyncState } from '../services/offlineStorage';
import { PWAInstallButton } from './PWAInstallButton';
import { SahirEmblem, SahirLogo } from './SahirBrand';

export type AppView =
  | 'home'
  | 'tournaments'
  | 'console'
  | 'quick_match'
  | 'scorecard'
  | 'events'
  | 'harness'
  | 'tests';

interface TopBarProps {
  activeView: AppView;
  syncState: SyncState;
  brandSettings: BrandSettings;
  hideHeaderBar?: boolean;
  onSelectView: (view: AppView) => void;
  onOpenMatchActions: () => void;
  onOpenMatchSettings?: () => void;
  onOpenQuickMatch: () => void;
  onOpenBackup: () => void;
  onOpenBrandSettings: () => void;
  onOpenBroadcastSync?: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; alsoActive?: AppView[] }[] = [
  { id: 'home', label: 'Home' },
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'console', label: 'Score' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'events', label: 'Event Log' },
  { id: 'tests', label: 'Engine Lab', alsoActive: ['harness'] },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  syncState,
  brandSettings,
  hideHeaderBar = false,
  onSelectView,
  onOpenMatchActions,
  onOpenMatchSettings,
  onOpenQuickMatch,
  onOpenBackup,
  onOpenBrandSettings,
  onOpenBroadcastSync,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const syncLabel =
    syncState.status === 'syncing'
      ? 'Saving…'
      : !syncState.isOnline
        ? 'Offline Ready · Saved on Device'
        : 'Online · Synced';

  const compactSyncLabel =
    syncState.status === 'syncing'
      ? 'Saving'
      : !syncState.isOnline
        ? 'Offline · Saved'
        : 'Online · Synced';

  const syncTitle =
    syncState.status === 'syncing'
      ? 'Writing match & tournament logs to IndexedDB...'
      : !syncState.isOnline
        ? 'Offline mode active — all deliveries and tournaments are safely saved on this device'
        : `Online · Saved to IndexedDB${
            syncState.lastSavedAt
              ? ` (${new Date(syncState.lastSavedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })})`
              : ''
          }`;

  return (
    <>
      {!hideHeaderBar && (
        <header className="sticky top-0 z-30 bg-[#184285] text-white border-b border-[#12336B] shadow-sm pt-[env(safe-area-inset-top)]">
          <div className="max-w-[1440px] mx-auto h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-5">
            <button
              type="button"
              onClick={() => onSelectView('home')}
              aria-label={`${brandSettings.organizationName} Home`}
              className="shrink-0 flex items-center gap-2 sm:gap-2.5 cursor-pointer rounded-lg focus-visible:outline-none group min-w-0"
            >
              {/* Compact Mobile Emblem Icon */}
              <span className="sm:hidden inline-flex items-center justify-center bg-white border border-[#E2E8F0] rounded-lg p-1.5 shadow-xs shrink-0">
                <SahirEmblem className="w-5 h-5" />
              </span>
              {/* Full Horizontal Brand Lockup on Desktop & Tablet */}
              <span className="hidden sm:inline-flex shrink-0">
                <SahirLogo
                  organizationName={brandSettings.organizationName}
                  size="sm"
                  pillSurface
                />
              </span>
              <span className="flex items-center gap-2 whitespace-nowrap">
                <span className="hidden sm:inline-block w-px h-5 bg-white/25" aria-hidden="true" />
                <span className="font-display text-xs sm:text-sm font-bold tracking-[0.06em] text-white group-hover:text-[#9BD2E9] transition-colors">
                  SAHIR<span className="hidden min-[390px]:inline"> CRICKET</span>
                </span>
              </span>
            </button>

            <div className="flex items-center gap-2 lg:gap-4 min-w-0">
              <nav
                aria-label="Primary"
                className="hidden md:flex items-center gap-4 lg:gap-5 overflow-x-auto no-scrollbar"
              >
                {NAV_ITEMS.map((item) => {
                  const active =
                    activeView === item.id ||
                    Boolean(item.alsoActive?.includes(activeView));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectView(item.id)}
                      className={`relative py-4 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'text-white'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {item.label}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[3px] bg-[#0095D9] rounded-t-full"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenBackup}
                  title={syncTitle}
                  aria-label={`Storage status: ${syncLabel}. Open offline backup.`}
                  className={`min-h-[36px] px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    syncState.status === 'syncing'
                      ? 'bg-amber-400/20 border-amber-300/50 text-amber-100'
                      : !syncState.isOnline
                        ? 'bg-emerald-500/20 border-emerald-300/45 text-emerald-100 hover:bg-emerald-500/30'
                        : 'bg-white/10 border-white/20 text-white hover:bg-white/15'
                  }`}
                >
                  {syncState.status === 'syncing' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : !syncState.isOnline ? (
                    <WifiOff className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  ) : syncState.idbActive ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
                  ) : (
                    <HardDrive className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  )}
                  <span className="hidden sm:inline 2xl:hidden">{compactSyncLabel}</span>
                  <span className="hidden 2xl:inline">{syncLabel}</span>
                </button>

                <span className="hidden sm:inline-flex">
                  <PWAInstallButton variant="header" />
                </span>

                {onOpenBroadcastSync && (
                  <button
                    type="button"
                    onClick={onOpenBroadcastSync}
                    title="OBS Studio Broadcast Overlay & Live Sync"
                    aria-label="Open OBS Broadcast Sync"
                    className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Tv className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
                    <span className="hidden xl:inline">OBS Sync</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenBrandSettings}
                  title="Brand & Scorecard Export Settings"
                  aria-label="Open Brand Settings"
                  className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Palette className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
                  <span className="hidden xl:inline">Brand</span>
                </button>

                {onOpenMatchSettings && (
                  <button
                    type="button"
                    onClick={onOpenMatchSettings}
                    title="Match Settings & Scoring Preferences"
                    aria-label="Open Match Settings"
                    className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#9BD2E9] shrink-0" />
                    <span className="hidden xl:inline">Settings</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenMatchActions}
                  title="Open Match Actions (Swap Strike, Retire, DLS, Lineups, Close Innings)"
                  aria-label="Open Match Actions"
                  className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-white/25 bg-white/15 text-white hover:bg-white/25 items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-white shrink-0" />
                  <span className="hidden sm:inline">Actions</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenQuickMatch}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'quick_match'
                      ? 'bg-white text-[#184285] border-white'
                      : 'bg-[#0095D9] text-white border-[#38BDF8]/50 hover:bg-[#0284C7]'
                  }`}
                >
                  Quick Match
                </button>

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="More tools and settings"
                  title="More tools & settings"
                  className="md:hidden min-h-[36px] min-w-[36px] px-2 py-1.5 rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Mobile / Tablet Overflow Sheet */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="More tools and settings"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#F4F6F9] border border-[#E2E8F0] shadow-2xl max-h-[88dvh] flex flex-col min-h-0 overflow-hidden"
          >
            <div className="shrink-0 px-4 py-3.5 bg-[#184285] text-white flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Tools &amp; Match Controls
                </h3>
                <p className="text-[11px] text-[#9BD2E9]">
                  {brandSettings.organizationName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white/85 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-2.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenMatchActions();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#184285] shrink-0" />
                  <div>
                    <div>Match Actions</div>
                    <div className="text-[11px] font-normal text-[#64748B]">
                      Swap strike, retire, DLS, lineups, close innings
                    </div>
                  </div>
                </button>

                {onOpenMatchSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenMatchSettings();
                    }}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#0095D9] shrink-0" />
                    <div>
                      <div>Match Settings</div>
                      <div className="text-[11px] font-normal text-[#64748B]">
                        Overs, wagon wheels, wide/no-ball &amp; super over rules
                      </div>
                    </div>
                  </button>
                )}

                {onOpenBroadcastSync && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenBroadcastSync();
                    }}
                    className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                  >
                    <Tv className="w-4 h-4 text-[#0095D9] shrink-0" />
                    <div>
                      <div>OBS Broadcast Sync</div>
                      <div className="text-[11px] font-normal text-[#64748B]">
                        Transparent OBS Browser Source URL &amp; live graphic switcher
                      </div>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenBrandSettings();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                >
                  <Palette className="w-4 h-4 text-[#184285] shrink-0" />
                  <div>
                    <div>Brand &amp; Export Theme</div>
                    <div className="text-[11px] font-normal text-[#64748B]">
                      Organization name &amp; PNG/PDF scorecard styling
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenBackup();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <HardDrive className="w-4 h-4 text-[#0095D9] shrink-0" />
                    <span>
                      <span className="block">Offline Backup &amp; Restore</span>
                      <span className="block text-[11px] font-normal text-[#64748B]">
                        {syncLabel}
                      </span>
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSelectView('tests');
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-3 cursor-pointer"
                >
                  <FlaskConical className="w-4 h-4 text-[#184285] shrink-0" />
                  <div>
                    <div>Engine Lab (Rule Tests &amp; Harness)</div>
                    <div className="text-[11px] font-normal text-[#64748B]">
                      Inspect scoring engine validation &amp; scenario replay
                    </div>
                  </div>
                </button>
              </div>

              <PWAInstallButton variant="card" />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Thumb Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E2E8F0] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] grid grid-cols-5 min-h-[3.5rem] pb-[env(safe-area-inset-bottom)]"
      >
        {(
          [
            { id: 'home', label: 'Home', Icon: Home },
            { id: 'tournaments', label: 'Tournaments', Icon: Trophy },
            { id: 'console', label: 'Score', Icon: Radio },
            { id: 'scorecard', label: 'Scorecard', Icon: ClipboardList },
            { id: 'events', label: 'Events', Icon: FileText },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectView(id)}
              className={`relative h-14 flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active
                  ? 'text-[#184285] font-bold'
                  : 'text-[#64748B] hover:text-[#184285]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-[2px] bg-[#0095D9] rounded-b-full"
                />
              )}
              <Icon className={`w-4 h-4 ${active ? 'text-[#0095D9]' : ''}`} />
              <span className="text-[10px] font-semibold">{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};

