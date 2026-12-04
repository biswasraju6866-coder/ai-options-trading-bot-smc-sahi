import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Power, Send, Settings, Volume2, VolumeX } from 'lucide-react';
import { BacktestModal } from './components/BacktestModal';
import { CenterCharts } from './components/CenterCharts';
import { LeftColumn } from './components/LeftColumn';
import { LivingAiCore } from './components/LivingAiCore';
import { RightColumn } from './components/RightColumn';
import { SettingsDrawer } from './components/SettingsDrawer';
import type {
  AgentEvaluation,
  AlertEvent,
  BacktestVariant,
  DeskSnapshot,
  InstrumentId,
  OptionPick,
} from './types/trading';
import { fireDesktopToast, playDeskChime } from './utils/audioAlert';

const RADAR_ORDER: InstrumentId[] = ['NIFTY', 'BANKNIFTY', 'SENSEX', 'GOLD', 'SILVER'];

export default function App() {
  const [snapshot, setSnapshot] = useState<DeskSnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedAgent, setSelectedAgent] = useState<AgentEvaluation | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Swarm Console state
  const [swarmInput, setSwarmInput] = useState('');
  const [swarmLoading, setSwarmLoading] = useState(false);
  const [swarmReply, setSwarmReply] = useState<{
    agent: string;
    answer: string;
    source?: string;
  } | null>(null);

  // Toast state
  const [activeToast, setActiveToast] = useState<AlertEvent | null>(null);
  const lastAlertIdRef = useRef<string | null>(null);

  // Backtester modal state
  const [backtestOpen, setBacktestOpen] = useState(false);
  const [backtestInst, setBacktestInst] = useState<InstrumentId>('NIFTY');
  const [backtestVariants, setBacktestVariants] = useState<BacktestVariant[]>([]);
  const [backtestLoading, setBacktestLoading] = useState(false);

  const handleIncomingSnapshot = useCallback(
    (next: DeskSnapshot) => {
      setSnapshot(next);
      if (next.latestAlert && next.latestAlert.id !== lastAlertIdRef.current) {
        lastAlertIdRef.current = next.latestAlert.id;
        setActiveToast(next.latestAlert);
        if (soundEnabled) {
          playDeskChime(next.latestAlert.type, next.latestAlert.pnl);
        }
        fireDesktopToast(next.latestAlert);
      }
    },
    [soundEnabled],
  );

  // Initial fetch + live WebSocket feed with automatic polling fallback
  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const fetchOnce = async () => {
      try {
        const res = await fetch('/api/snapshot');
        if (res.ok && !cancelled) {
          const data = (await res.json()) as DeskSnapshot;
          handleIncomingSnapshot(data);
        }
      } catch {
        // Retry via WS/poll
      }
    };

    void fetchOnce();

    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/desk`);
      ws.onopen = () => {
        if (!cancelled) setWsConnected(true);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type: string;
            data: DeskSnapshot;
          };
          if (msg.type === 'SNAPSHOT' && msg.data && !cancelled) {
            handleIncomingSnapshot(msg.data);
          }
        } catch {
          // ignore malformed frame
        }
      };
      ws.onclose = () => {
        if (!cancelled) setWsConnected(false);
      };
      ws.onerror = () => {
        if (!cancelled) setWsConnected(false);
      };
    } catch {
      setWsConnected(false);
    }

    pollTimer = setInterval(() => {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        void fetchOnce();
      }
    }, 1500);

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (ws) ws.close();
    };
  }, [handleIncomingSnapshot]);

  // Auto-dismiss toast after 5s
  useEffect(() => {
    if (!activeToast) return;
    const t = setTimeout(() => setActiveToast(null), 5200);
    return () => clearTimeout(t);
  }, [activeToast]);

  const selectInstrument = async (instrumentId: InstrumentId) => {
    const res = await fetch('/api/instrument', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instrumentId }),
    });
    if (res.ok) {
      handleIncomingSnapshot((await res.json()) as DeskSnapshot);
    }
  };

  const executeSide = async (side: 'CE' | 'PE', instrumentId?: InstrumentId, strike?: number) => {
    setBusyAction('exec');
    try {
      const res = await fetch('/api/trade/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instrumentId: instrumentId ?? snapshot?.activeInstrument,
          side,
          strike,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        snapshot?: DeskSnapshot;
      };
      if (data.snapshot) handleIncomingSnapshot(data.snapshot);
      if (data.error) {
        setSwarmReply({ agent: 'Guardian', answer: data.error });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecutePick = (pick: OptionPick) => {
    void executeSide(pick.side, pick.instrumentId, pick.strike);
  };

  const closePosition = async (positionId: string) => {
    const res = await fetch('/api/trade/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positionId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { snapshot: DeskSnapshot };
      handleIncomingSnapshot(data.snapshot);
    }
  };

  const toggleKillSwitch = async () => {
    const res = await fetch('/api/guardian/kill-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const data = (await res.json()) as { snapshot: DeskSnapshot };
      handleIncomingSnapshot(data.snapshot);
    }
  };

  const toggleAutoTrade = async () => {
    if (!snapshot) return;
    setBusyAction('auto');
    try {
      const nextAuto = !snapshot.strategy.autoExecute;
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategy: { autoExecute: nextAuto } }),
      });
      if (res.ok) {
        const data = (await res.json()) as { snapshot: DeskSnapshot };
        handleIncomingSnapshot(data.snapshot);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const resetStreak = async () => {
    const res = await fetch('/api/guardian/reset-streak', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { snapshot: DeskSnapshot };
      handleIncomingSnapshot(data.snapshot);
      setSwarmReply({
        agent: 'Guardian',
        answer: 'AEGIS consecutive loss streak and post-loss cooldown timer reset to 0.',
      });
    }
  };

  const saveSettings = async (payload: {
    sahi?: {
      baseUrl: string;
      apiKey: string;
      accessToken: string;
      accountLabel: string;
    };
    strategy: DeskSnapshot['strategy'];
    risk: DeskSnapshot['risk'];
  }) => {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      message?: string;
      error?: string;
      snapshot?: DeskSnapshot;
    };
    if (data.snapshot) handleIncomingSnapshot(data.snapshot);
    setSwarmReply({
      agent: 'Chronicler',
      answer: data.error ?? data.message ?? 'Desk configuration persisted to SQLite.',
    });
  };

  const askSwarm = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setSwarmLoading(true);
    try {
      const res = await fetch('/api/swarm/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          agent: string;
          answer: string;
          source?: string;
        };
        setSwarmReply(data);
      }
    } finally {
      setSwarmLoading(false);
    }
  };

  const triggerTestToast = async () => {
    const res = await fetch('/api/toast/test', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { alert: AlertEvent; snapshot: DeskSnapshot };
      handleIncomingSnapshot(data.snapshot);
    }
  };

  const runBacktest = async (instId: InstrumentId) => {
    setBacktestInst(instId);
    setBacktestOpen(true);
    setBacktestLoading(true);
    try {
      const res = await fetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instrumentId: instId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { variants: BacktestVariant[] };
        setBacktestVariants(data.variants);
      }
    } finally {
      setBacktestLoading(false);
    }
  };

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#040814] flex items-center justify-center text-slate-300 font-mono text-[13px]">
        Initializing Synthetic Edge Pro — UltrasonicOS 7-Agent Desk...
      </div>
    );
  }

  const activeInst = snapshot.instruments[snapshot.activeInstrument];
  const pnlPositive = snapshot.capital.netPnl >= 0;

  return (
    <div className="min-h-screen bg-[#040814] text-slate-100 flex flex-col px-3 py-2 max-w-[1600px] mx-auto">
      {/* Live Toast Overlay (Desktop + In-App) */}
      {activeToast && (
        <div
          role="status"
          className="fixed top-3 right-3 z-50 w-[330px] bento-cell border-sky-400/50 p-2.5 shadow-xl shadow-sky-950/70"
        >
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[12px] font-semibold text-sky-300 truncate">
              {activeToast.title}
            </span>
            <span className="text-[10.5px] font-mono text-slate-400 shrink-0">
              {activeToast.timestamp}
            </span>
          </div>
          <p className="text-[11.5px] text-slate-200 leading-snug">{activeToast.body}</p>
        </div>
      )}

      {/* TOP STRIP: Brand + Compact Status Metrics + Settings Trigger */}
      <header className="bento-cell px-3 py-2 mb-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand Title (max 14px headline) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <h1 className="text-[14px] font-bold tracking-tight text-slate-50 whitespace-nowrap">
              Synthetic Edge Pro — UltrasonicOS 7-Agent Desk
            </h1>
            <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
              {snapshot.serverTimeIst}
            </span>
          </div>

          {/* Compact Status Metrics (unboxed tabular metadata with separators) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-mono tabular-nums">
            <span>
              <span className="text-slate-400">API </span>
              <span className="text-emerald-400 font-semibold">
                {snapshot.sahi.apiOnline ? 'ONLINE' : 'DOWN'}
              </span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <span className="text-slate-400">Auth </span>
              <span className={snapshot.sahi.authenticated ? 'text-emerald-400 font-semibold' : 'text-sky-300 font-semibold'}>
                {snapshot.sahi.authenticated ? 'SAHI LIVE' : 'PAPER'}
              </span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <span className="text-slate-400">Feed </span>
              <span className="text-emerald-400 font-semibold">
                {snapshot.sahi.feedHealthPct}%{wsConnected ? ' WS' : ''}
              </span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <span className="text-slate-400">Best </span>
              <span className="text-violet-300 font-semibold">{snapshot.bestInstrument}</span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <span className="text-slate-400">Cap </span>
              <span className="text-slate-100 font-semibold">
                ₹{Math.round(snapshot.capital.carryForwardCapital).toLocaleString('en-IN')}
              </span>
              <span className="text-sky-300/90 text-[10.5px]">
                {' '}(Free ₹{Math.round(snapshot.capital.availableCapital ?? 0).toLocaleString('en-IN')})
              </span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <span className="text-slate-400">Net P&L </span>
              <span className={pnlPositive ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                {pnlPositive ? '+' : ''}₹{Math.round(snapshot.capital.netPnl).toLocaleString('en-IN')} ({pnlPositive ? '+' : ''}
                {snapshot.capital.netPnlPct.toFixed(2)}%)
              </span>
            </span>
            {snapshot.serviceCharges && (
              <>
                <span className="text-slate-600">·</span>
                <span title="Daily Service Charge (₹10 Buy + ₹10 Sell + ₹10 Tax per trade)">
                  <span className="text-slate-400">Daily Chg </span>
                  <span className="text-amber-300 font-semibold">
                    ₹{Math.round(snapshot.serviceCharges.dailyTotalChargesInr).toLocaleString('en-IN')}
                  </span>
                  <span className="text-slate-400 text-[10.5px]">
                    {' '}({snapshot.serviceCharges.todayTotalTrades} trd)
                  </span>
                </span>
              </>
            )}
          </div>

          {/* Right Controls: Auto Trade Toggle + Sound + Collapsible Settings */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busyAction === 'auto'}
              onClick={() => void toggleAutoTrade()}
              title="Toggle Autonomous 5-Market Auto-Trading ON or OFF"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-semibold rounded border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                snapshot.strategy.autoExecute
                  ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-rose-500/15 border-rose-400/45 text-rose-300 hover:bg-rose-500/25'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              Auto Trade: {snapshot.strategy.autoExecute ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              title={soundEnabled ? 'Mute Chime' : 'Enable Chime'}
              className="p-1.5 rounded border border-sky-400/20 bg-[#060c1b] text-slate-300 hover:text-sky-300 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                settingsOpen
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'bg-[#060c1b] border-sky-400/20 text-slate-200 hover:border-sky-400/45'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>
          </div>
        </div>

        {/* 1-Line Live Market Radar Bar: NIFTY | BANKNIFTY | SENSEX | GOLD | SILVER */}
        <div className="mt-2 pt-2 border-t border-sky-400/12 flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-semibold text-slate-400 shrink-0 mr-1">
            Market Radar
          </span>
          {RADAR_ORDER.map((id) => {
            const item = snapshot.instruments[id];
            const isSelected = id === snapshot.activeInstrument;
            const isBest = id === snapshot.bestInstrument && !item.regime.isConsolidating;
            const up = item.changePct >= 0;
            const chop = item.regime.isConsolidating;
            return (
              <button
                key={id}
                type="button"
                onClick={() => void selectInstrument(id)}
                className={`flex items-center gap-2 px-2.5 py-1 rounded-md border text-[11.5px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-sky-500/18 border-sky-400/55 text-slate-50'
                    : isBest
                      ? 'bg-emerald-500/10 border-emerald-400/35 text-slate-200 hover:border-emerald-400/55'
                      : 'bg-[#060c1b] border-sky-400/14 text-slate-300 hover:border-sky-400/35'
                }`}
              >
                <span className="font-sans font-semibold text-slate-100">{id}</span>
                <span>{item.spot.toFixed(1)}</span>
                <span className={up ? 'text-emerald-400' : 'text-rose-400'}>
                  {up ? '+' : ''}
                  {item.changePct.toFixed(2)}%
                </span>
                <span
                  className={`text-[10.5px] font-semibold ${
                    chop
                      ? 'text-amber-400'
                      : item.directionBias === 'CE'
                        ? 'text-emerald-400'
                        : item.directionBias === 'PE'
                          ? 'text-rose-400'
                          : 'text-slate-400'
                  }`}
                >
                  {chop ? 'CHOP' : item.directionBias}
                </span>
              </button>
            );
          })}
          <span className="ml-auto text-[11px] font-mono text-sky-300 whitespace-nowrap shrink-0 pl-2">
            Auto-Scan: {snapshot.bestInstrument}
          </span>
        </div>
      </header>

      {/* Collapsible Settings Drawer */}
      <SettingsDrawer
        snapshot={snapshot}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSave={saveSettings}
      />

      {/* UNIFIED 3-COLUMN BENTO COMMAND CENTER (Zero Tabs, Zero Sidebar) */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 items-stretch">
        {/* LEFT COLUMN (3 cols) */}
        <div className="lg:col-span-3 flex flex-col">
          <LeftColumn
            snapshot={snapshot}
            onSelectInstrument={(id) => void selectInstrument(id)}
            onExecuteSide={(side) => void executeSide(side)}
            onClosePosition={(id) => void closePosition(id)}
            onToggleKillSwitch={() => void toggleKillSwitch()}
            busyAction={busyAction}
          />
        </div>

        {/* CENTER COLUMN (6 cols) — LIVING ANIMATED AI CORE + DATA STREAMS + CHARTS */}
        <div className="lg:col-span-6 flex flex-col">
          <section className="bento-cell-core flex-1 flex flex-col">
            <LivingAiCore
              instrument={activeInst}
              evaluation={snapshot.evaluation}
              selectedAgentId={selectedAgent?.id ?? null}
              onSelectAgent={(ag) => {
                setSelectedAgent(ag);
                setSwarmReply({
                  agent: ag.name,
                  answer: `${ag.role} (${ag.confidencePct}% · ${ag.status}): ${ag.summary}`,
                });
              }}
            />
            <CenterCharts snapshot={snapshot} />
          </section>
        </div>

        {/* RIGHT COLUMN (3 cols) */}
        <div className="lg:col-span-3 flex flex-col">
          <RightColumn
            snapshot={snapshot}
            onExecutePick={handleExecutePick}
            onOpenBacktester={() => void runBacktest(snapshot.activeInstrument)}
          />
        </div>
      </main>

      {/* SWARM CONSOLE RESPONSE STRIP (Inline when active) */}
      {swarmReply && (
        <div className="mt-2 bento-cell px-3 py-1.5 border-violet-400/35 flex items-start justify-between gap-3">
          <div className="text-[11.5px] leading-snug">
            <span className="font-semibold text-violet-300 mr-2">
              {swarmReply.agent}:
            </span>
            <span className="text-slate-200">{swarmReply.answer}</span>
          </div>
          <button
            type="button"
            onClick={() => setSwarmReply(null)}
            className="text-[11px] font-mono text-slate-400 hover:text-slate-200 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* BOTTOM ACTION BAR: Quick Prompts + Swarm Console Input + Test Toast */}
      <footer className="mt-2 bento-cell px-3 py-2 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void askSwarm('Why?')}
            className="px-2.5 py-1 text-[11.5px] font-medium rounded bg-[#060c1b] hover:bg-sky-500/20 border border-sky-400/25 text-sky-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            Why?
          </button>
          <button
            type="button"
            onClick={() => void askSwarm('Liquidity')}
            className="px-2.5 py-1 text-[11.5px] font-medium rounded bg-[#060c1b] hover:bg-sky-500/20 border border-sky-400/25 text-sky-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            Liquidity
          </button>
          <button
            type="button"
            onClick={() => void askSwarm('Guardian')}
            className="px-2.5 py-1 text-[11.5px] font-medium rounded bg-[#060c1b] hover:bg-violet-500/20 border border-violet-400/25 text-violet-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            Guardian
          </button>
          <button
            type="button"
            onClick={() => void resetStreak()}
            className="px-2.5 py-1 text-[11.5px] font-medium rounded bg-[#060c1b] hover:bg-amber-500/20 border border-amber-400/25 text-amber-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            Reset Streak
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!swarmInput.trim() || swarmLoading) return;
            const q = swarmInput;
            setSwarmInput('');
            void askSwarm(q);
          }}
          className="flex-1 min-w-[220px] flex items-center gap-1.5"
        >
          <input
            type="text"
            value={swarmInput}
            onChange={(e) => setSwarmInput(e.target.value)}
            placeholder="Ask a question... (e.g. NIFTY synthetic parity edge, MCX Gold BSL sweep, or open SL status)"
            className="flex-1 bg-[#050a18] border border-sky-400/22 focus:border-sky-400/60 focus:outline-none rounded px-2.5 py-1 text-[12px] text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={swarmLoading}
            className="inline-flex items-center gap-1 px-3 py-1 text-[11.5px] font-semibold rounded bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {swarmLoading ? 'Thinking' : 'Ask'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => void triggerTestToast()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-medium rounded bg-violet-500/18 hover:bg-violet-500/30 border border-violet-400/35 text-violet-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5" />
          Test Toast
        </button>
      </footer>

      {/* A/B/C/D Backtester Modal */}
      <BacktestModal
        open={backtestOpen}
        instrumentId={backtestInst}
        variants={backtestVariants}
        loading={backtestLoading}
        onChangeInstrument={(id) => void runBacktest(id)}
        onClose={() => setBacktestOpen(false)}
      />
    </div>
  );
}
