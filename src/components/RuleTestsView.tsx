import React, { useMemo, useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import { RuleTestResult, runAllRuleTests } from '../engine/tests';

export const RuleTestsView: React.FC = () => {
  const [runCount, setRunCount] = useState<number>(1);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const results = useMemo(() => {
    void runCount;
    return runAllRuleTests();
  }, [runCount]);

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;

  const categories = [
    'all',
    'Extras',
    'Dismissals',
    'Strike & Overs',
    'Undo & Edit',
    'Formats & DLS',
    'Match Rules',
    'Super Over',
    'Tournament & NRR',
  ];

  const visible = results.filter(
    (r: RuleTestResult) => categoryFilter === 'all' || r.category === categoryFilter
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1E293B]">
            Rule &amp; Invariant Tests
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Live verification executed directly against the event-sourced state engine and undo/redo reducer.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-xs font-mono tabular-nums text-[#475569]">
            <strong className="text-emerald-700">{passedCount} passed</strong>
            <span className="mx-1.5 text-[#CBD5E1]">·</span>
            <strong className={failedCount > 0 ? 'text-[#E14B5A]' : 'text-[#64748B]'}>
              {failedCount} failed
            </strong>
            <span className="mx-1.5 text-[#CBD5E1]">·</span>
            <span>{results.length} total</span>
          </div>
          <button
            type="button"
            onClick={() => setRunCount((c) => c + 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#184285] rounded-lg hover:bg-[#256BB2] transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Re-run Suite
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              categoryFilter === cat
                ? 'bg-[#184285] text-white'
                : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#0095D9]'
            }`}
          >
            {cat === 'all' ? 'All Categories' : cat}
          </button>
        ))}
      </div>

      <div className="scoresheet-card divide-y divide-[#E2E8F0] overflow-hidden">
        {visible.map((test) => {
          const open = expandedId === test.id;
          return (
            <div key={test.id} className="transition-colors hover:bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setExpandedId(open ? null : test.id)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {test.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#E14B5A] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1E293B] truncate">
                      {test.name}
                    </div>
                    <div className="text-xs text-[#64748B] mt-0.5">
                      {test.category} · {test.detail}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-xs font-mono font-bold shrink-0 ${
                    test.passed ? 'text-emerald-700' : 'text-[#E14B5A]'
                  }`}
                >
                  {test.passed ? 'PASS' : 'FAIL'}
                </span>
              </button>
              {open && (
                <div className="px-12 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] font-mono">
                  <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
                    <div className="text-[#64748B] font-sans font-semibold mb-1">Expected</div>
                    <div className="text-[#1E293B] break-words">{test.expected}</div>
                  </div>
                  <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
                    <div className="text-[#64748B] font-sans font-semibold mb-1">Actual</div>
                    <div className="text-[#1E293B] break-words">{test.actual}</div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
