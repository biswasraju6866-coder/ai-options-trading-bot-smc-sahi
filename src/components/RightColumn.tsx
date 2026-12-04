import React from 'react';
import { BarChart3, CheckCircle2, XCircle } from 'lucide-react';
import type { DeskSnapshot, OptionPick } from '../types/trading';

interface RightColumnProps {
  snapshot: DeskSnapshot;
  onExecutePick: (pick: OptionPick) => void;
  onOpenBacktester: () => void;
}

export const RightColumn: React.FC<RightColumnProps> = ({
  snapshot,
  onExecutePick,
  onOpenBacktester,
}) => {
  const ev = snapshot.evaluation;
  const r = 22;
  const circ = 2 * Math.PI * r;
  const healthOffset = circ - (ev.healthPct / 100) * circ;

  return (
    <div className="flex flex-col gap-2.5 min-w-0">
      {/* 1. Real-Time Analyst Insights */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[13px] font-semibold text-slate-100">
            Real-Time Analyst Insights
          </h2>
          <span className="text-[11px] font-mono text-sky-300">
            {ev.convictionScore.toFixed(1)}/10
          </span>
        </div>

        <p className="text-[11.5px] text-slate-200 leading-relaxed mb-1.5">
          {ev.whyThisTrade}
        </p>

        {ev.confluenceDrivers.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-2">
            {ev.confluenceDrivers.slice(0, 3).map((drv, idx) => (
              <span
                key={idx}
                className="text-[10.5px] font-mono text-sky-300 bg-[#060c1b] border border-sky-400/18 rounded px-1.5 py-0.5"
              >
                {drv}
              </span>
            ))}
          </div>
        )}

        <div className="border-t border-sky-400/10 pt-1.5 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400">
            Invalidation Conditions
          </div>
          {ev.invalidationConditions.slice(0, 2).map((cond, i) => (
            <div
              key={i}
              className="text-[11px] text-rose-300/90 leading-snug flex gap-1.5"
            >
              <span className="font-mono text-rose-400 shrink-0">•</span>
              <span>{cond}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Top Option Picks (Budget-Aware ATM/OTM Strikes) */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[13px] font-semibold text-slate-100">
            Top Option Picks
          </h2>
          <span className="text-[10.5px] font-mono text-sky-300">
            Fits ₹{Math.round(snapshot.capital.carryForwardCapital).toLocaleString('en-IN')}
          </span>
        </div>

        <div className="space-y-2">
          {ev.topOptionPicks.map((pick) => {
            const isCe = pick.side === 'CE';
            return (
              <button
                key={pick.symbol}
                type="button"
                onClick={() => onExecutePick(pick)}
                className={`w-full text-left group cursor-pointer ${
                  pick.affordable ? '' : 'opacity-70'
                }`}
              >
                <div className="flex items-center justify-between text-[11.5px] mb-0.5">
                  <span className="font-semibold text-slate-100 group-hover:text-sky-300 transition-colors truncate">
                    {pick.symbol}{' '}
                    <span className="text-[10px] font-mono text-violet-300">
                      {pick.moneyness}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-300 shrink-0 ml-1">
                    ₹{pick.ltp.toFixed(1)}{' '}
                    <span className={pick.affordable ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
                      ₹{Math.round(pick.lotCostInr).toLocaleString('en-IN')}
                    </span>
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCe
                        ? 'bg-gradient-to-r from-sky-400 to-emerald-400'
                        : 'bg-gradient-to-r from-violet-500 to-rose-400'
                    }`}
                    style={{ width: `${pick.scorePct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400 mt-0.5">
                  <span className={pick.affordable ? 'text-emerald-300/90' : 'text-amber-300/80'}>
                    {pick.edge}
                  </span>
                  <span>
                    Δ {pick.delta.toFixed(2)} · IV {pick.iv.toFixed(1)}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Recent Trades (SQLite Journal) + A/B/C/D Backtester */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[13px] font-semibold text-slate-100">
            Recent Trades
          </h2>
          <button
            type="button"
            onClick={onOpenBacktester}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-violet-300 bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/30 rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <BarChart3 className="w-3 h-3" />
            A/B/C/D Backtest
          </button>
        </div>

        <div className="divide-y divide-sky-400/10 max-h-[118px] overflow-y-auto desk-scroll">
          {snapshot.recentTrades.slice(0, 5).map((t) => {
            const win = t.pnl >= 0;
            return (
              <div
                key={t.id}
                className="flex items-center justify-between py-1 text-[11.5px] gap-2"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-100 truncate">
                    {t.symbol}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-400">
                    {t.exitReason.replace('_', ' ')} · {t.mode} ·{' '}
                    <span className="text-amber-300/90">-₹{t.charges ?? 30} chg</span>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div
                    className={`font-semibold ${
                      win ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {win ? '+' : ''}₹{t.pnl.toFixed(0)}
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    {win ? '+' : ''}
                    {t.pnlPct.toFixed(1)}%
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. System Health Ring + Checkmarks */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[13px] font-semibold text-slate-100">
            System Health
          </h2>
          <span className="text-[11px] font-mono text-emerald-400">
            {snapshot.sahi.wsLatencyMs}ms WS
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-[56px] h-[56px] shrink-0">
            <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90">
              <circle
                cx="28"
                cy="28"
                r={r}
                fill="none"
                stroke="rgba(148,163,184,0.16)"
                strokeWidth="5"
              />
              <circle
                cx="28"
                cy="28"
                r={r}
                fill="none"
                stroke={ev.healthPct >= 85 ? '#10b981' : '#f59e0b'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={healthOffset}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center font-mono tabular-nums text-[12px] font-bold text-slate-100">
              {ev.healthPct}%
            </div>
          </div>

          <div className="flex-1 grid grid-cols-1 gap-1 text-[11px]">
            {ev.healthChecks.map((chk) => (
              <div
                key={chk.label}
                className="flex items-center justify-between gap-1"
              >
                <span className="flex items-center gap-1.5 text-slate-300 truncate">
                  {chk.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  )}
                  {chk.label}
                </span>
                <span className="font-mono text-slate-400 shrink-0">
                  {chk.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Live Telemetry Stream */}
      <section className="bento-cell p-2.5 flex-1 flex flex-col min-h-[148px]">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[13px] font-semibold text-slate-100">
            Live Telemetry
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            SQLite Stream ({snapshot.telemetry.length})
          </span>
        </div>

        <div className="space-y-1.5 overflow-y-auto flex-1 max-h-[215px] desk-scroll font-mono text-[10.5px]">
          {snapshot.telemetry.slice(0, 14).map((evItem) => {
            const lvlColor =
              evItem.level === 'VETO'
                ? 'text-rose-400'
                : evItem.level === 'EXEC'
                  ? 'text-emerald-400'
                  : evItem.level === 'SIGNAL'
                    ? 'text-sky-300'
                    : evItem.level === 'WARN'
                      ? 'text-amber-300'
                      : 'text-slate-400';
            return (
              <div
                key={evItem.id}
                className="flex items-start gap-1.5 leading-snug"
              >
                <span className="text-slate-500 shrink-0">{evItem.time}</span>
                <span className={`${lvlColor} font-semibold shrink-0`}>
                  {evItem.agent}
                </span>
                <span className="text-slate-300 truncate">{evItem.message}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
