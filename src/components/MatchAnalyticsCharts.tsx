import React, { useMemo, useState } from 'react';
import { ComputedMatchState, InningsState } from '../engine/types';
import { SahirEmblem } from './SahirBrand';

export type AnalyticsChartTab = 'worm' | 'manhattan' | 'run_rate';

interface MatchAnalyticsChartsProps {
  match: ComputedMatchState;
  defaultTab?: AnalyticsChartTab;
}

interface OverPoint {
  over: number; // 1-indexed
  inn1Runs: number | null;
  inn1CumRuns: number | null;
  inn1Wickets: number;
  inn1CumWickets: number;
  inn1Crr: number | null;
  inn1Bowler: string | null;
  inn2Runs: number | null;
  inn2CumRuns: number | null;
  inn2Wickets: number;
  inn2CumWickets: number;
  inn2Crr: number | null;
  inn2Rrr: number | null;
  inn2Bowler: string | null;
}

function buildOverSeries(
  inn1?: InningsState,
  inn2?: InningsState
): OverPoint[] {
  const maxCompleted = Math.max(
    inn1?.overs.length ?? 0,
    inn2?.overs.length ?? 0
  );
  if (maxCompleted === 0) return [];

  const points: OverPoint[] = [];

  for (let i = 0; i < maxCompleted; i++) {
    const ov1 = inn1?.overs[i];
    const ov2 = inn2?.overs[i];

    points.push({
      over: i + 1,
      inn1Runs: ov1 ? ov1.runsInOver : null,
      inn1CumRuns: ov1 ? ov1.teamScoreAtEnd : null,
      inn1Wickets: ov1 ? ov1.wicketsInOver : 0,
      inn1CumWickets: ov1 ? ov1.cumulativeWickets : points[i - 1]?.inn1CumWickets ?? 0,
      inn1Crr: ov1 ? ov1.runRateAtEnd : null,
      inn1Bowler: ov1 ? ov1.bowlerName : null,
      inn2Runs: ov2 ? ov2.runsInOver : null,
      inn2CumRuns: ov2 ? ov2.teamScoreAtEnd : null,
      inn2Wickets: ov2 ? ov2.wicketsInOver : 0,
      inn2CumWickets: ov2 ? ov2.cumulativeWickets : points[i - 1]?.inn2CumWickets ?? 0,
      inn2Crr: ov2 ? ov2.runRateAtEnd : null,
      inn2Rrr: ov2 ? ov2.requiredRunRateAtEnd : null,
      inn2Bowler: ov2 ? ov2.bowlerName : null,
    });
  }

  return points;
}

export const MatchAnalyticsCharts: React.FC<MatchAnalyticsChartsProps> = ({
  match,
  defaultTab = 'worm',
}) => {
  const [activeTab, setActiveTab] = useState<AnalyticsChartTab>(defaultTab);
  const [hoverOver, setHoverOver] = useState<number | null>(null);

  const inn1 = match.inningsMap[1];
  const inn2 = match.inningsMap[2];

  const series = useMemo(() => buildOverSeries(inn1, inn2), [inn1, inn2]);

  if (series.length === 0) {
    return (
      <div className="scoresheet-card p-8 text-center text-xs text-[#64748B] flex flex-col items-center gap-2.5">
        <SahirEmblem className="w-7 h-7 opacity-40" />
        <span>Record deliveries to unlock interactive Worm, Manhattan, and Run Rate charts.</span>
      </div>
    );
  }

  const activePoint =
    hoverOver !== null
      ? series.find((p) => p.over === hoverOver) ?? series[series.length - 1]
      : series[series.length - 1];

  // Shared SVG geometry
  const W = 760;
  const H = 290;
  const PAD_L = 44;
  const PAD_R = 20;
  const PAD_T = 22;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const maxOversX = Math.max(series.length, 1);

  const xForOver = (overNum: number) =>
    PAD_L + (overNum / maxOversX) * plotW;

  // Worm bounds
  const maxCumRuns = Math.max(
    20,
    ...(series.map((p) => p.inn1CumRuns ?? 0)),
    ...(series.map((p) => p.inn2CumRuns ?? 0)),
    inn2?.target ?? 0
  );
  const wormYMax = Math.ceil(maxCumRuns / 20) * 20;
  const yForWorm = (val: number) =>
    PAD_T + plotH - (val / Math.max(1, wormYMax)) * plotH;

  // Manhattan bounds
  const maxOverRuns = Math.max(
    8,
    ...series.map((p) => Math.max(p.inn1Runs ?? 0, p.inn2Runs ?? 0))
  );
  const manYMax = Math.ceil(maxOverRuns / 4) * 4;
  const yForManhattan = (val: number) =>
    PAD_T + plotH - (val / Math.max(1, manYMax)) * plotH;

  // Run Rate bounds
  const maxRate = Math.max(
    10,
    ...series.map((p) =>
      Math.max(p.inn1Crr ?? 0, p.inn2Crr ?? 0, Math.min(24, p.inn2Rrr ?? 0))
    )
  );
  const rrYMax = Math.ceil(maxRate / 2) * 2;
  const yForRR = (val: number) =>
    PAD_T + plotH - (Math.min(rrYMax, val) / Math.max(1, rrYMax)) * plotH;

  const buildPolyline = (
    pts: Array<{ x: number; y: number }>
  ): string => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const inn1WormPts = [
    { x: xForOver(0), y: yForWorm(0) },
    ...series
      .filter((p) => p.inn1CumRuns !== null)
      .map((p) => ({ x: xForOver(p.over), y: yForWorm(p.inn1CumRuns!) })),
  ];

  const inn2WormPts =
    inn2 && series.some((p) => p.inn2CumRuns !== null)
      ? [
          { x: xForOver(0), y: yForWorm(0) },
          ...series
            .filter((p) => p.inn2CumRuns !== null)
            .map((p) => ({ x: xForOver(p.over), y: yForWorm(p.inn2CumRuns!) })),
        ]
      : [];

  const inn1RRPts = series
    .filter((p) => p.inn1Crr !== null)
    .map((p) => ({ x: xForOver(p.over), y: yForRR(p.inn1Crr!) }));

  const inn2RRPts = series
    .filter((p) => p.inn2Crr !== null)
    .map((p) => ({ x: xForOver(p.over), y: yForRR(p.inn2Crr!) }));

  const inn2RRRPts = series
    .filter((p) => p.inn2Rrr !== null)
    .map((p) => ({ x: xForOver(p.over), y: yForRR(p.inn2Rrr!) }));

  const xTickStep = maxOversX <= 12 ? 1 : maxOversX <= 25 ? 2 : 5;

  return (
    <div className="scoresheet-card p-3.5 sm:p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#1E293B]">
            Match Analytics
          </h2>
          <p className="text-xs text-[#64748B]">
            Hover or tap any over to inspect progression, wickets, and rate momentum
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] border border-[#E2E8F0] rounded-xl self-start max-w-full overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'worm', label: 'Worm Graph' },
              { id: 'manhattan', label: 'Manhattan' },
              { id: 'run_rate', label: 'Run Rate Trend' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#184285] text-white'
                  : 'text-[#475569] hover:text-[#184285]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Legend & Live Inspection Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {inn1 && (
            <span className="inline-flex items-center gap-2 text-[#1E293B] font-semibold">
              <span className="w-3.5 h-1.5 rounded bg-[#0095D9]" />
              {inn1.battingTeam.shortCode} (1st)
            </span>
          )}
          {inn2 && inn2.overs.length > 0 && (
            <span className="inline-flex items-center gap-2 text-[#1E293B] font-semibold">
              <span className="w-3.5 h-1.5 rounded bg-[#184285]" />
              {inn2.battingTeam.shortCode} (2nd)
            </span>
          )}
          {activeTab === 'run_rate' && inn2 && inn2.overs.length > 0 && (
            <span className="inline-flex items-center gap-2 text-[#475569]">
              <span className="w-3 border-t-2 border-dashed border-[#D97706]" />
              Required RR
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-[#64748B]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E14B5A]" />
            Wicket
          </span>
        </div>

        <div className="font-mono tabular-nums text-[11px] sm:text-xs flex flex-wrap items-center gap-3 text-[#475569]">
          <span className="text-[#64748B] font-bold">
            Over {activePoint.over}
          </span>
          {activePoint.inn1CumRuns !== null && inn1 && (
            <span>
              <strong className="text-[#0095D9]">{inn1.battingTeam.shortCode}</strong>:{' '}
              {activeTab === 'manhattan'
                ? `${activePoint.inn1Runs}r`
                : `${activePoint.inn1CumRuns}/${activePoint.inn1CumWickets}`}
              {activePoint.inn1Crr !== null && activeTab === 'run_rate'
                ? ` (${activePoint.inn1Crr.toFixed(2)} RPO)`
                : ''}
              {activePoint.inn1Wickets > 0 && (
                <span className="text-[#E14B5A] ml-1 font-bold">
                  · {activePoint.inn1Wickets}W
                </span>
              )}
            </span>
          )}
          {activePoint.inn2CumRuns !== null && inn2 && (
            <span>
              <strong className="text-[#184285]">{inn2.battingTeam.shortCode}</strong>:{' '}
              {activeTab === 'manhattan'
                ? `${activePoint.inn2Runs}r`
                : `${activePoint.inn2CumRuns}/${activePoint.inn2CumWickets}`}
              {activePoint.inn2Crr !== null && activeTab === 'run_rate'
                ? ` (${activePoint.inn2Crr.toFixed(2)} RPO`
                : ''}
              {activePoint.inn2Rrr !== null && activeTab === 'run_rate'
                ? ` · RRR ${activePoint.inn2Rrr.toFixed(2)})`
                : activeTab === 'run_rate' && activePoint.inn2Crr !== null
                  ? ')'
                  : ''}
              {activePoint.inn2Wickets > 0 && (
                <span className="text-[#E14B5A] ml-1 font-bold">
                  · {activePoint.inn2Wickets}W
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Interactive SVG Plot */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-2 sm:p-3 overflow-x-auto modal-scroll">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full min-w-[540px] h-auto select-none"
          role="img"
          aria-label="Cricket match analytics chart"
        >
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const y = PAD_T + plotH * (1 - frac);
            const labelVal =
              activeTab === 'worm'
                ? Math.round(wormYMax * frac)
                : activeTab === 'manhattan'
                  ? Math.round(manYMax * frac)
                  : Math.round(rrYMax * frac);
            return (
              <g key={idx}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={W - PAD_R}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth={1}
                />
                <text
                  x={PAD_L - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#64748B] text-[10px] font-mono tabular-nums"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {/* X-axis over labels */}
          {series.map((pt) => {
            const x =
              activeTab === 'manhattan'
                ? PAD_L + ((pt.over - 0.5) / maxOversX) * plotW
                : xForOver(pt.over);
            if (pt.over !== 1 && pt.over !== maxOversX && pt.over % xTickStep !== 0) {
              return null;
            }
            return (
              <text
                key={`xt_${pt.over}`}
                x={x}
                y={H - 10}
                textAnchor="middle"
                className="fill-[#64748B] text-[10px] font-mono tabular-nums"
              >
                {pt.over}
              </text>
            );
          })}

          {/* Active hover vertical guide */}
          {activePoint && (
            <line
              x1={
                activeTab === 'manhattan'
                  ? PAD_L + ((activePoint.over - 0.5) / maxOversX) * plotW
                  : xForOver(activePoint.over)
              }
              y1={PAD_T}
              x2={
                activeTab === 'manhattan'
                  ? PAD_L + ((activePoint.over - 0.5) / maxOversX) * plotW
                  : xForOver(activePoint.over)
              }
              y2={PAD_T + plotH}
              stroke="#94A3B8"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}

          {/* WORM GRAPH */}
          {activeTab === 'worm' && (
            <>
              {inn2?.target && inn2.target <= wormYMax && (
                <g>
                  <line
                    x1={PAD_L}
                    y1={yForWorm(inn2.target)}
                    x2={W - PAD_R}
                    y2={yForWorm(inn2.target)}
                    stroke="#D97706"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    opacity={0.8}
                  />
                  <text
                    x={W - PAD_R - 4}
                    y={yForWorm(inn2.target) - 5}
                    textAnchor="end"
                    className="fill-[#B45309] text-[10px] font-mono tabular-nums font-bold"
                  >
                    Target {inn2.target}
                  </text>
                </g>
              )}

              {inn1WormPts.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#0095D9"
                  strokeWidth={2.75}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={buildPolyline(inn1WormPts)}
                />
              )}
              {inn2WormPts.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#184285"
                  strokeWidth={3}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={buildPolyline(inn2WormPts)}
                />
              )}

              {/* Wicket dots on Worm */}
              {series.map((pt) => (
                <g key={`ww_${pt.over}`}>
                  {pt.inn1CumRuns !== null && pt.inn1Wickets > 0 && (
                    <circle
                      cx={xForOver(pt.over)}
                      cy={yForWorm(pt.inn1CumRuns)}
                      r={4.5}
                      fill="#E14B5A"
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  )}
                  {pt.inn2CumRuns !== null && pt.inn2Wickets > 0 && (
                    <circle
                      cx={xForOver(pt.over)}
                      cy={yForWorm(pt.inn2CumRuns)}
                      r={4.5}
                      fill="#E14B5A"
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              ))}
            </>
          )}

          {/* MANHATTAN CHART */}
          {activeTab === 'manhattan' && (
            <>
              {series.map((pt) => {
                const slotW = plotW / maxOversX;
                const hasBoth = inn2 && inn2.overs.length > 0;
                const barW = hasBoth
                  ? Math.max(4, Math.min(18, slotW * 0.36))
                  : Math.max(6, Math.min(28, slotW * 0.62));
                const center = PAD_L + (pt.over - 0.5) * slotW;
                const x1 = hasBoth ? center - barW - 1 : center - barW / 2;
                const x2 = center + 1;

                return (
                  <g key={`man_${pt.over}`}>
                    {pt.inn1Runs !== null && (
                      <>
                        <rect
                          x={x1}
                          y={yForManhattan(pt.inn1Runs)}
                          width={barW}
                          height={Math.max(2, PAD_T + plotH - yForManhattan(pt.inn1Runs))}
                          rx={2}
                          fill="#0095D9"
                          opacity={hoverOver === pt.over ? 1 : 0.88}
                        />
                        {pt.inn1Wickets > 0 && (
                          <g>
                            <circle
                              cx={x1 + barW / 2}
                              cy={Math.max(PAD_T + 5, yForManhattan(pt.inn1Runs) - 7)}
                              r={4}
                              fill="#E14B5A"
                            />
                            {pt.inn1Wickets > 1 && (
                              <text
                                x={x1 + barW / 2}
                                y={Math.max(PAD_T + 5, yForManhattan(pt.inn1Runs) - 14)}
                                textAnchor="middle"
                                className="fill-[#E14B5A] text-[9px] font-mono font-bold"
                              >
                                {pt.inn1Wickets}W
                              </text>
                            )}
                          </g>
                        )}
                      </>
                    )}
                    {pt.inn2Runs !== null && (
                      <>
                        <rect
                          x={x2}
                          y={yForManhattan(pt.inn2Runs)}
                          width={barW}
                          height={Math.max(2, PAD_T + plotH - yForManhattan(pt.inn2Runs))}
                          rx={2}
                          fill="#184285"
                          opacity={hoverOver === pt.over ? 1 : 0.9}
                        />
                        {pt.inn2Wickets > 0 && (
                          <g>
                            <circle
                              cx={x2 + barW / 2}
                              cy={Math.max(PAD_T + 5, yForManhattan(pt.inn2Runs) - 7)}
                              r={4}
                              fill="#E14B5A"
                            />
                            {pt.inn2Wickets > 1 && (
                              <text
                                x={x2 + barW / 2}
                                y={Math.max(PAD_T + 5, yForManhattan(pt.inn2Runs) - 14)}
                                textAnchor="middle"
                                className="fill-[#E14B5A] text-[9px] font-mono font-bold"
                              >
                                {pt.inn2Wickets}W
                              </text>
                            )}
                          </g>
                        )}
                      </>
                    )}
                  </g>
                );
              })}
            </>
          )}

          {/* RUN RATE TREND */}
          {activeTab === 'run_rate' && (
            <>
              {inn1RRPts.length > 0 && (
                <polyline
                  fill="none"
                  stroke="#0095D9"
                  strokeWidth={2.75}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={buildPolyline(inn1RRPts)}
                />
              )}
              {inn2RRPts.length > 0 && (
                <polyline
                  fill="none"
                  stroke="#184285"
                  strokeWidth={3}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={buildPolyline(inn2RRPts)}
                />
              )}
              {inn2RRRPts.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#D97706"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  points={buildPolyline(inn2RRRPts)}
                />
              )}
              {series.map((pt) => (
                <g key={`rr_${pt.over}`}>
                  {pt.inn1Crr !== null && (
                    <circle
                      cx={xForOver(pt.over)}
                      cy={yForRR(pt.inn1Crr)}
                      r={pt.inn1Wickets > 0 ? 4.5 : 2.5}
                      fill={pt.inn1Wickets > 0 ? '#E14B5A' : '#0095D9'}
                    />
                  )}
                  {pt.inn2Crr !== null && (
                    <circle
                      cx={xForOver(pt.over)}
                      cy={yForRR(pt.inn2Crr)}
                      r={pt.inn2Wickets > 0 ? 4.5 : 2.5}
                      fill={pt.inn2Wickets > 0 ? '#E14B5A' : '#184285'}
                    />
                  )}
                </g>
              ))}
            </>
          )}

          {/* Invisible hit zones per over for smooth hover/tap inspection */}
          {series.map((pt) => {
            const slotW = plotW / maxOversX;
            const hitX = PAD_L + (pt.over - 1) * slotW;
            return (
              <rect
                key={`hit_${pt.over}`}
                x={hitX}
                y={PAD_T}
                width={slotW}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverOver(pt.over)}
                onClick={() => setHoverOver(pt.over)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};
