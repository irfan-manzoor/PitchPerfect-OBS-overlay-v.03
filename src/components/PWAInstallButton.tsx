import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../services/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'header'
            ? 'min-h-[36px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-[#9BD2E9]/50 bg-[#0095D9] hover:bg-[#0284C7] text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs'
            : 'w-full min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl bg-[#0095D9] hover:bg-[#0284C7] text-white inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'header'
              ? 'min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer'
              : 'w-full min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#ECEFF3] text-[#184285] inline-flex items-center justify-center gap-2 cursor-pointer'
          }
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install Sahir Associates Cricket on iOS"
          >
            <div className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] max-h-[88dvh] flex flex-col min-h-0 overflow-hidden shadow-2xl">
              <div className="shrink-0 px-5 py-3.5 bg-[#184285] text-white flex items-center justify-between">
                <h3 className="font-display text-base font-bold">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 text-white/80 hover:text-white cursor-pointer"
                  aria-label="Close guide"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-3 text-xs text-[#334155]">
                <p className="leading-relaxed">
                  Add <strong>Sahir Associates Cricket</strong> to your home screen for full-screen offline scoring on the ground:
                </p>
                <ol className="flex flex-col gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5">
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#184285]">1.</span>
                    <span>
                      Tap the <Share className="w-3.5 h-3.5 inline text-[#0095D9] mx-0.5" /> <strong>Share</strong> button in Safari&apos;s toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#184285]">2.</span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#184285]">3.</span>
                    <span>
                      Tap <strong>Add</strong> — launches offline without Safari chrome.
                    </span>
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[42px] w-full rounded-xl bg-[#184285] hover:bg-[#256BB2] text-white font-bold text-xs cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
