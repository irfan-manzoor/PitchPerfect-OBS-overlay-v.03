import React, { useEffect, useState } from 'react';
import { Award, Loader2, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import { ComputedMatchState } from '../engine/types';
import {
  isDeviceOffline,
  OfflineAIError,
  requestPostMatchEditorial,
} from '../services/aiCommentary';
import { PostMatchEditorial } from '../services/offlineStorage';

interface PostMatchEditorialCardProps {
  match: ComputedMatchState;
  editorial: PostMatchEditorial | null;
  onSaveEditorial: (editorial: PostMatchEditorial) => void;
}

export const PostMatchEditorialCard: React.FC<PostMatchEditorialCardProps> = ({
  match,
  editorial,
  onSaveEditorial,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineNotice, setIsOfflineNotice] = useState(false);
  const [isOnline, setIsOnline] = useState(() => !isDeviceOffline());

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      setIsOfflineNotice(false);
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleGenerate = async () => {
    if (isDeviceOffline()) {
      setIsOfflineNotice(true);
      setError(
        'Offline mode — connect to the internet to generate AI editorial & POTM. Scorecard data and PNG/PDF/JSON exports remain 100% available offline.'
      );
      return;
    }
    setLoading(true);
    setError(null);
    setIsOfflineNotice(false);
    try {
      const result = await requestPostMatchEditorial(match);
      onSaveEditorial(result);
    } catch (err) {
      setIsOfflineNotice(err instanceof OfflineAIError);
      setError(
        err instanceof Error ? err.message : 'Unable to generate match editorial.'
      );
    } finally {
      setLoading(false);
    }
  };

  const hasDeliveries = match.totalEvents > 0;

  return (
    <div className="scoresheet-card overflow-hidden">
      <div className="px-5 py-4 bg-[#ECEFF3] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#1E293B] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0095D9]" />
            Post-Match Editorial &amp; Player of the Match
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            AI match report &amp; POTM pick grounded in live scorecard statistics
          </p>
        </div>

        <button
          type="button"
          disabled={!hasDeliveries || loading}
          onClick={handleGenerate}
          className="min-h-[38px] px-4 py-1.5 bg-[#184285] hover:bg-[#256BB2] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Drafting Report…
            </>
          ) : !isOnline ? (
            <>
              <WifiOff className="w-3.5 h-3.5 text-[#9BD2E9]" />
              Offline (AI Paused)
            </>
          ) : editorial ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate Report
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Generate Editorial &amp; POTM
            </>
          )}
        </button>
      </div>

      {error && (
        <div
          className={`px-5 py-3 border-b text-xs font-medium ${
            isOfflineNotice
              ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {error}
        </div>
      )}

      {!editorial ? (
        <div className="px-5 py-7 text-center text-xs text-[#64748B]">
          {hasDeliveries
            ? 'Click "Generate Editorial & POTM" to create a grounded post-match summary and Player of the Match recommendation (also embedded into Summary PNG & PDF exports).'
            : 'Score or load match deliveries to generate an editorial summary.'}
        </div>
      ) : (
        <div className="p-5 flex flex-col gap-5">
          <div>
            <h3 className="font-display text-lg font-bold text-[#1E293B]">
              {editorial.headline}
            </h3>
            <div className="mt-2.5 flex flex-col gap-2.5 text-sm text-[#334155] leading-relaxed">
              {editorial.summaryParagraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Player of the Match */}
            <div className="lg:col-span-5 bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-700">
                <Award className="w-4 h-4" />
                PLAYER OF THE MATCH
              </div>
              <div>
                <div className="font-display text-base font-bold text-[#1E293B]">
                  {editorial.playerOfTheMatch.playerName}{' '}
                  {editorial.playerOfTheMatch.teamShortCode && (
                    <span className="font-mono text-xs text-[#64748B]">
                      ({editorial.playerOfTheMatch.teamShortCode})
                    </span>
                  )}
                </div>
                <div className="font-mono tabular-nums text-xs font-bold text-emerald-700 mt-1">
                  {editorial.playerOfTheMatch.performanceLine}
                </div>
                <p className="text-xs text-[#475569] mt-2 leading-relaxed">
                  {editorial.playerOfTheMatch.rationale}
                </p>
              </div>
            </div>

            {/* Key Turning Points */}
            <div className="lg:col-span-7 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
              <div className="text-xs font-bold text-[#184285] mb-2.5">
                Decisive Turning Points
              </div>
              <ul className="flex flex-col gap-2 text-xs text-[#334155]">
                {editorial.keyMoments.map((km, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#0095D9] mt-0.5">
                      0{idx + 1}
                    </span>
                    <span className="leading-relaxed">{km}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
