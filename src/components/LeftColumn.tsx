import React from 'react';
import { ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { DeskSnapshot, InstrumentId } from '../types/trading';

interface LeftColumnProps {
  snapshot: DeskSnapshot;
  onSelectInstrument: (id: InstrumentId) => void;
  onExecuteSide: (side: 'CE' | 'PE') => void;
  onClosePosition: (id: string) => void;
  onToggleKillSwitch: () => void;
  busyAction: string | null;
}

const SparklineSvg: React.FC<{ data: number[]; positive: boolean }> = ({
  data,
  positive,
}) => {
  const w = 78;
  const h = 24;
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = Math.max(0.01, max - min);
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - 2 - ((v - min) / range) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = positive ? '#10b981' : '#f43f5e';
  const fillPts = `0,${h} ${pts} ${w},${h}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-[78px] h-[24px] shrink-0 overflow-visible">
      <polygon points={fillPts} fill={stroke} opacity="0.14" />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
      />
    </svg>
  );
};

export const LeftColumn: React.FC<LeftColumnProps> = ({
  snapshot,
  onSelectInstrument,
  onExecuteSide,
  onClosePosition,
  onToggleKillSwitch,
  busyAction,
}) => {
  const instruments = Object.values(snapshot.instruments);
  const active = snapshot.instruments[snapshot.activeInstrument];
  const ev = snapshot.evaluation;
  const guardian = ev.guardianCheck;

  // Conviction Ring math
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (ev.convictionPct / 100) * circumference;
  const ringColor =
    ev.coreState === 'CE_BUY'
      ? '#10b981'
      : ev.coreState === 'PE_BUY' || ev.coreState === 'VETO'
        ? '#f43f5e'
        : '#38bdf8';

  return (
    <div className="flex flex-col gap-2.5 min-w-0">
      {/* 1. Live Market Waves (5 Instruments with Autonomous Regime Scanner) */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[13px] font-semibold text-slate-100">
            Live Market Waves
          </h2>
          <span className="text-[10.5px] font-mono text-sky-300">
            5-Mkt Auto-Scan
          </span>
        </div>

        <div className="divide-y divide-sky-400/10">
          {instruments.map((inst) => {
            const isActive = inst.id === snapshot.activeInstrument;
            const pos = inst.changePct >= 0;
            const scanItem = snapshot.marketScanner?.find((m) => m.instrumentId === inst.id);
            const isChop = inst.regime.isConsolidating;
            const regimeTag = isChop
              ? 'CHOP · SKIP'
              : inst.regime.type === 'TRENDING_UP'
                ? 'TREND ↑'
                : inst.regime.type === 'TRENDING_DOWN'
                  ? 'TREND ↓'
                  : 'SWEEP';
            const regimeColor = isChop
              ? 'text-amber-400'
              : inst.regime.type === 'TRENDING_UP'
                ? 'text-emerald-400'
                : inst.regime.type === 'TRENDING_DOWN'
                  ? 'text-rose-400'
                  : 'text-violet-300';

            return (
              <button
                key={inst.id}
                type="button"
                onClick={() => onSelectInstrument(inst.id)}
                className={`w-full flex items-center justify-between gap-1.5 py-1.5 px-1.5 text-left rounded transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-sky-500/12 ring-1 ring-sky-400/35'
                    : 'hover:bg-slate-800/45'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-semibold text-slate-100">
                      {inst.id}
                    </span>
                    <span className={`text-[10px] font-mono font-semibold ${regimeColor}`}>
                      {regimeTag}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-mono tabular-nums text-slate-400 truncate max-w-[138px]">
                    {scanItem?.affordableStrike && scanItem.affordableCostInr
                      ? `${scanItem.affordableStrike.split(' (')[0]} · ₹${Math.round(scanItem.affordableCostInr)}`
                      : `ER ${inst.regime.efficiencyRatio.toFixed(2)} · Over Cap`}
                  </div>
                </div>

                <SparklineSvg data={inst.sparkline} positive={pos} />

                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[12px] font-semibold text-slate-100">
                    {inst.spot.toFixed(1)}
                  </div>
                  <div
                    className={`text-[11px] ${
                      pos ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {pos ? '+' : ''}
                    {inst.changePct.toFixed(2)}%
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Order Flow Split (CE vs PE) */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[13px] font-semibold text-slate-100">
            Order Flow Split
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            {active.id} · Sprd {active.orderFlow.relativeSpreadRatio.toFixed(2)}x
          </span>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
          <span className="text-emerald-400 font-semibold">
            CE {active.orderFlow.cePct}%
          </span>
          <span className="text-rose-400 font-semibold">
            PE {active.orderFlow.pePct}%
          </span>
        </div>

        <div className="w-full h-2.5 rounded-full bg-slate-900 overflow-hidden flex border border-sky-400/15">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-300"
            style={{ width: `${active.orderFlow.cePct}%` }}
          />
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-rose-500 transition-all duration-300"
            style={{ width: `${active.orderFlow.pePct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
          <span>
            {active.orderFlow.absorptionDetected
              ? 'Absorption Active'
              : 'Normal Book Depth'}
          </span>
          <span
            className={
              active.orderFlow.buyWallTrap
                ? 'text-amber-400 font-medium'
                : 'text-sky-300 font-mono tabular-nums'
            }
          >
            {active.orderFlow.buyWallTrap
              ? 'Buy-Wall Trap'
              : `Net Δ ${active.orderFlow.netDelta >= 0 ? '+' : ''}${active.orderFlow.netDelta}`}
          </span>
        </div>
      </section>

      {/* 3. Conviction Ring Gauge + Quick Executioner */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[13px] font-semibold text-slate-100">
            Conviction Gauge
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            Min {snapshot.strategy.minConvictionScore.toFixed(1)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-[78px] h-[78px] shrink-0">
            <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke="rgba(148, 163, 184, 0.16)"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke={ringColor}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                style={{ transition: 'stroke-dashoffset 320ms ease' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center font-mono tabular-nums">
              <span className="text-[14px] font-bold text-slate-100">
                {ev.convictionPct}%
              </span>
              <span className="text-[10px] text-slate-400">
                {ev.convictionScore.toFixed(1)}/10
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="text-[11.5px] text-slate-300 leading-snug truncate">
              <span className="font-mono text-sky-300 font-semibold">
                {snapshot.strategy.executionMode}
              </span>{' '}
              · {ev.topOptionPicks[0]
                ? `${ev.topOptionPicks[0].strike} ${ev.topOptionPicks[0].moneyness} (₹${Math.round(ev.topOptionPicks[0].lotCostInr)})`
                : `${active.atmStrike} ATM`}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!guardian.allowed || busyAction === 'exec'}
                onClick={() => onExecuteSide('CE')}
                className="px-2 py-1.5 text-[11.5px] font-semibold rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/35 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
              >
                Buy CE
              </button>
              <button
                type="button"
                disabled={!guardian.allowed || busyAction === 'exec'}
                onClick={() => onExecuteSide('PE')}
                className="px-2 py-1.5 text-[11.5px] font-semibold rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-400/35 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
              >
                Buy PE
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Live Positions & AEGIS Risk Summary */}
      <section className="bento-cell p-2.5 flex-1 flex flex-col">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-[13px] font-semibold text-slate-100 whitespace-nowrap">
              Positions & AEGIS Risk
            </h2>
            <span className="text-[10.5px] font-mono text-sky-300 whitespace-nowrap">
              ({snapshot.positions.length} Open)
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleKillSwitch}
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
              guardian.killSwitch
                ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                : 'bg-slate-900 border-sky-400/20 text-slate-300 hover:border-rose-400/45'
            }`}
          >
            {guardian.killSwitch ? (
              <ShieldAlert className="w-3 h-3 text-rose-400" />
            ) : (
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
            )}
            {guardian.killSwitch ? 'Kill ON' : 'Kill Off'}
          </button>
        </div>

        {/* Open Positions — Detailed Trade Value, Strike, Lots, SL & Target */}
        {snapshot.positions.length === 0 ? (
          <div className="bg-[#060c1b] border border-sky-400/12 rounded p-2 mb-2 text-[11px] text-slate-400">
            No open position · Standing by for {snapshot.strategy.minConvictionScore.toFixed(1)}+ confluence ({snapshot.strategy.lotsPerTrade} lots configured).
          </div>
        ) : (
          <div className="space-y-2 pb-2 border-b border-sky-400/10 max-h-[210px] overflow-y-auto desk-scroll">
            {snapshot.positions.map((pos) => {
              const up = pos.unrealizedPnl >= 0;
              const deployedInr = Math.round(pos.entryPrice * pos.qty);
              const maxRiskInr = Math.round(Math.max(0, pos.entryPrice - pos.fixedSl) * pos.qty);
              const targetProfitInr = Math.round(Math.max(0, pos.targetPrice - pos.entryPrice) * pos.qty);
              const span = Math.max(0.01, pos.targetPrice - pos.fixedSl);
              const ltpPct = Math.max(2, Math.min(98, ((pos.currentPrice - pos.fixedSl) / span) * 100));
              const entryPct = Math.max(2, Math.min(98, ((pos.entryPrice - pos.fixedSl) / span) * 100));

              return (
                <div
                  key={pos.id}
                  className="bg-[#060c1b] border border-sky-400/16 rounded-md p-2 space-y-1.5"
                >
                  {/* Header: Strike & Side + Unrealized P&L + Close */}
                  <div className="flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-slate-100 truncate">
                          {pos.symbol}
                        </span>
                        <span className="text-[10px] font-mono text-sky-300 shrink-0">
                          {pos.lots} {pos.lots === 1 ? 'Lot' : 'Lots'} · {pos.qty} Qty
                        </span>
                      </div>
                      <div className="text-[10.5px] font-mono tabular-nums text-slate-400">
                        Trade Value:{' '}
                        <strong className="text-slate-100">
                          ₹{deployedInr.toLocaleString('en-IN')}
                        </strong>{' '}
                        · {pos.moneyness || 'OTM'} ({pos.strike} {pos.side})
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[12px] font-mono tabular-nums font-bold ${
                          up ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {up ? '+' : ''}₹{pos.unrealizedPnl.toFixed(0)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onClosePosition(pos.id)}
                        title="Close Position"
                        className="p-0.5 rounded hover:bg-rose-500/25 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Entry / LTP / Fixed SL / Target 4-Cell Grid */}
                  <div className="grid grid-cols-2 gap-1 font-mono tabular-nums text-[10.5px]">
                    <div className="bg-[#040814] border border-sky-400/10 rounded px-1.5 py-1 flex items-center justify-between">
                      <span className="text-slate-400">Entry / LTP</span>
                      <span className="text-slate-100 font-semibold">
                        ₹{pos.entryPrice.toFixed(1)} / <span className={up ? 'text-emerald-300' : 'text-rose-300'}>₹{pos.currentPrice.toFixed(1)}</span>
                      </span>
                    </div>
                    <div className="bg-[#040814] border border-sky-400/10 rounded px-1.5 py-1 flex items-center justify-between">
                      <span className="text-slate-400">Trail SL</span>
                      <span className="text-sky-300 font-semibold">₹{pos.trailingSl.toFixed(1)}</span>
                    </div>
                    <div className="bg-[#040814] border border-rose-400/18 rounded px-1.5 py-1 flex items-center justify-between">
                      <span className="text-rose-300">Stop Loss</span>
                      <span className="text-rose-300 font-semibold">
                        ₹{pos.fixedSl.toFixed(1)} (-₹{maxRiskInr.toLocaleString('en-IN')})
                      </span>
                    </div>
                    <div className="bg-[#040814] border border-emerald-400/18 rounded px-1.5 py-1 flex items-center justify-between">
                      <span className="text-emerald-300">Target</span>
                      <span className="text-emerald-300 font-semibold">
                        ₹{pos.targetPrice.toFixed(1)} (+₹{targetProfitInr.toLocaleString('en-IN')})
                      </span>
                    </div>
                  </div>

                  {/* Visual SL -> Entry -> LTP -> Target Progress Bar */}
                  <div className="space-y-0.5">
                    <div className="relative h-1.5 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-500/75 via-sky-400/75 to-emerald-400/85"
                        style={{ width: `${ltpPct}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white/80"
                        style={{ left: `${entryPct}%` }}
                        title={`Entry ₹${pos.entryPrice.toFixed(1)}`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9.5px] font-mono tabular-nums text-slate-400">
                      <span className="text-rose-300">SL ₹{pos.fixedSl.toFixed(1)}</span>
                      <span className="text-amber-300/90" title="₹10 Buy + ₹10 Sell + ₹10 Tax">
                        Chg -₹{pos.estCharges ?? 30} (10+10+10)
                      </span>
                      <span className="text-emerald-300">TP ₹{pos.targetPrice.toFixed(1)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Latest Closed Trade Summary (Strike, Lots, Deployed ₹, SL, Target & ₹30 Charges) */}
        {snapshot.recentTrades[0] && (() => {
          const last = snapshot.recentTrades[0];
          const instInfo = snapshot.instruments[last.instrumentId];
          const lotSize = instInfo?.lotSize ?? 1;
          const lots = Math.max(1, Math.round(last.qty / lotSize));
          const deployedInr = Math.round(last.entryPrice * last.qty);
          const estSl = last.entryPrice * (1 - snapshot.strategy.fixedSlPct / 100);
          const estTp = last.entryPrice * (1 + snapshot.strategy.targetPct / 100);
          const win = last.pnl >= 0;
          const chg = last.charges ?? 30;
          return (
            <div className="mt-2 pb-2 border-b border-sky-400/10">
              <div className="flex items-center justify-between text-[10.5px] mb-1">
                <span className="text-slate-400 font-semibold">Last Trade Execution</span>
                <span className={`font-mono font-semibold ${win ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {win ? '+' : ''}₹{last.pnl.toFixed(0)} ({last.exitReason.replace('_', ' ')})
                </span>
              </div>
              <div className="bg-[#060c1b] border border-sky-400/12 rounded px-2 py-1.5 font-mono tabular-nums text-[10.5px] space-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-100 font-semibold">
                    {last.symbol} · {lots} {lots === 1 ? 'Lot' : 'Lots'} ({last.qty} Qty)
                  </span>
                  <span className="text-sky-300">₹{deployedInr.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>
                    In ₹{last.entryPrice.toFixed(1)} → Out ₹{last.exitPrice.toFixed(1)}{' '}
                    <span className="text-amber-300/90">(-₹{chg})</span>
                  </span>
                  <span>
                    <span className="text-rose-300">SL ₹{estSl.toFixed(0)}</span> ·{' '}
                    <span className="text-emerald-300">TP ₹{estTp.toFixed(0)}</span>
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* AEGIS Risk Grid */}
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-2 text-[11px] font-mono tabular-nums">
          <div className="flex justify-between">
            <span className="text-slate-400">Loss Used</span>
            <span className={guardian.dailyLossUsedPct > 65 ? 'text-rose-400' : 'text-slate-200'}>
              {guardian.dailyLossUsedPct.toFixed(0)}%
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Trades</span>
            <span className="text-slate-200">
              {guardian.tradesToday}/{guardian.maxTradesPerDay}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Loss Streak</span>
            <span className={guardian.consecutiveLosses > 0 ? 'text-amber-300' : 'text-emerald-400'}>
              {guardian.consecutiveLosses}/{guardian.maxConsecutiveLosses}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Cooldown</span>
            <span className="text-slate-200">{guardian.cooldownRemainingSec}s</span>
          </div>
        </div>

        {/* Daily Loss Shield Progress Bar + Executioner Guardrails */}
        <div className="mt-2 pt-2 border-t border-sky-400/10 space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
            <span className="text-slate-400">AEGIS Daily Shield</span>
            <span className="text-slate-300">
              Cap ₹{guardian.dailyLossLimitInr.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                guardian.dailyLossUsedPct > 70
                  ? 'bg-rose-500'
                  : guardian.dailyLossUsedPct > 40
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.max(4, guardian.dailyLossUsedPct)}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-1 pt-1 font-mono tabular-nums text-[10px]">
            <div className="bg-[#060c1b] border border-sky-400/12 rounded px-1.5 py-1">
              <div className="text-slate-400">Fixed SL</div>
              <div className="text-slate-100 font-semibold">{snapshot.strategy.fixedSlPct}%</div>
            </div>
            <div className="bg-[#060c1b] border border-sky-400/12 rounded px-1.5 py-1">
              <div className="text-slate-400">Trail SL</div>
              <div className="text-sky-300 font-semibold">{snapshot.strategy.trailingSlPct}%</div>
            </div>
            <div className="bg-[#060c1b] border border-sky-400/12 rounded px-1.5 py-1">
              <div className="text-slate-400">Cat SL</div>
              <div className="text-rose-300 font-semibold">{snapshot.strategy.catastropheSlPct}%</div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400 pt-0.5">
            <span>Wick Delay: <strong className="text-slate-200">{snapshot.strategy.wickProtectionSec}s</strong></span>
            <span>3m Scalp Hold: <strong className="text-slate-200">{snapshot.strategy.minScalpHoldSec}s</strong></span>
          </div>
        </div>
      </section>

      {/* 5. Compact OI Call vs Put Chart (Moved beneath Positions & AEGIS Risk) */}
      <section className="bento-cell p-2.5">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-[12.5px] font-semibold text-slate-100">
            OI Call vs Put
          </h2>
          <span className="text-[10.5px] font-mono tabular-nums text-sky-300">
            {active.id} · PCR {active.oiProfile.pcr.toFixed(2)}
          </span>
        </div>

        {(() => {
          const maxOi = Math.max(1, ...active.strikes.flatMap((s) => [s.ceOi, s.peOi]));
          return (
            <svg viewBox="0 0 264 84" className="w-full h-[84px] block select-none">
              {[20, 44, 66].map((y) => (
                <line
                  key={y}
                  x1="6"
                  y1={y}
                  x2="258"
                  y2={y}
                  stroke="rgba(148,163,184,0.11)"
                  strokeWidth="0.6"
                />
              ))}
              {active.strikes.map((sq, idx) => {
                const groupX = 10 + idx * 50;
                const ceH = Math.max(5, (sq.ceOi / maxOi) * 52);
                const peH = Math.max(5, (sq.peOi / maxOi) * 52);
                const isAtm = sq.strike === active.atmStrike;
                return (
                  <g key={sq.strike} transform={`translate(${groupX}, 0)`}>
                    <rect
                      x="4"
                      y={68 - ceH}
                      width="14"
                      height={ceH}
                      rx="1.8"
                      fill="#f43f5e"
                      opacity={isAtm ? '0.96' : '0.74'}
                    />
                    <text
                      x="11"
                      y={65 - ceH}
                      textAnchor="middle"
                      fill="#fda4af"
                      fontSize="6.8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {(sq.ceOi / 100000).toFixed(1)}L
                    </text>
                    <rect
                      x="21"
                      y={68 - peH}
                      width="14"
                      height={peH}
                      rx="1.8"
                      fill="#38bdf8"
                      opacity={isAtm ? '0.96' : '0.74'}
                    />
                    <text
                      x="28"
                      y={65 - peH}
                      textAnchor="middle"
                      fill="#7dd3fc"
                      fontSize="6.8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {(sq.peOi / 100000).toFixed(1)}L
                    </text>
                    <text
                      x="19.5"
                      y="80"
                      textAnchor="middle"
                      fill={isAtm ? '#f8fafc' : '#94a3b8'}
                      fontSize="8.2"
                      fontWeight={isAtm ? '700' : '400'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {sq.strike}
                    </text>
                  </g>
                );
              })}
            </svg>
          );
        })()}

        <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums mt-1 pt-1 border-t border-sky-400/10">
          <span className="text-rose-300">CE Wall {active.oiProfile.callWall}</span>
          <span className="text-slate-400">{active.oiProfile.oiTrend.replace('_', ' ')}</span>
          <span className="text-sky-300">PE Wall {active.oiProfile.putWall}</span>
        </div>
      </section>
    </div>
  );
};
