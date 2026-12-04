import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { UltrasonicJournalDb } from './server/journalDb.ts';
import { selectAffordableStrike, UltrasonicTradingEngine } from './server/marketEngine.ts';
import { SahiBrokerClient } from './server/sahiClient.ts';
import { askSwarmConsole } from './server/swarmAi.ts';
import type { InstrumentId, RiskConfig, StrategyConfig } from './src/types/trading.ts';

const VALID_INSTRUMENTS: Set<InstrumentId> = new Set([
  'NIFTY',
  'BANKNIFTY',
  'SENSEX',
  'GOLD',
  'SILVER',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  const journal = new UltrasonicJournalDb(process.env.SQLITE_DB_PATH);
  await journal.init();

  const sahi = new SahiBrokerClient();
  const engine = new UltrasonicTradingEngine(journal);

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/desk' });

  const broadcastSnapshot = (snapshot: unknown) => {
    const payload = JSON.stringify({ type: 'SNAPSHOT', data: snapshot });
    wss.clients.forEach((client: WebSocket) => {
      if (client.readyState === 1) {
        client.send(payload);
      }
    });
  };

  wss.on('connection', (ws: WebSocket) => {
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    ws.send(JSON.stringify({ type: 'SNAPSHOT', data: snap }));
  });

  // 1-second real-time 5-instrument engine tick loop
  setInterval(() => {
    const snap = engine.stepMarketTick(sahi.getStatus());
    broadcastSnapshot(snap);
  }, 1000);

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      desk: 'Synthetic Edge Pro — UltrasonicOS 7-Agent Desk',
      sahi: sahi.getStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Full live desk snapshot
  app.get('/api/snapshot', (_req, res) => {
    res.json(engine.getCurrentSnapshot(sahi.getStatus()));
  });

  // Switch active instrument
  app.post('/api/instrument', (req, res) => {
    const raw = String(req.body?.instrumentId ?? '').toUpperCase() as InstrumentId;
    if (!VALID_INSTRUMENTS.has(raw)) {
      res.status(400).json({ error: 'Invalid instrumentId' });
      return;
    }
    engine.setActiveInstrument(raw);
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    broadcastSnapshot(snap);
    res.json(snap);
  });

  // Manual or one-click Executioner entry
  app.post('/api/trade/execute', async (req, res) => {
    const rawInst = String(req.body?.instrumentId ?? engine.getActiveInstrument()).toUpperCase() as InstrumentId;
    const side = String(req.body?.side ?? '').toUpperCase();
    if (!VALID_INSTRUMENTS.has(rawInst) || (side !== 'CE' && side !== 'PE')) {
      res.status(400).json({ error: 'Invalid instrumentId or side (CE/PE)' });
      return;
    }

    const snapBefore = engine.getCurrentSnapshot(sahi.getStatus());
    if (!snapBefore.evaluation.guardianCheck.allowed) {
      res.status(403).json({
        error: `Guardian AEGIS Veto: ${snapBefore.evaluation.guardianCheck.reason}`,
        snapshot: snapBefore,
      });
      return;
    }

    const strategy = journal.getStrategyConfig();
    const riskState = journal.getRiskState();
    const inst = snapBefore.instruments[rawInst];
    const requestedStrike =
      typeof req.body?.strike === 'number' && Number.isFinite(req.body.strike)
        ? req.body.strike
        : undefined;
    const availableCap = engine.getAvailableCapital(riskState);
    const affordablePick = selectAffordableStrike(
      inst,
      side,
      availableCap,
      strategy.lotsPerTrade,
      4,
      requestedStrike,
    );

    if (!affordablePick) {
      res.status(400).json({
        error: `Capital Limit: ₹${Math.round(availableCap).toLocaleString('en-IN')} available cannot cover ${rawInst} ${requestedStrike ?? 'OTM'} ${side} + ₹30 charges. Close open position or choose a lower-cost OTM strike.`,
        snapshot: snapBefore,
      });
      return;
    }

    let routeNote = `Manual Desk Order (${affordablePick.moneyness})`;
    if (strategy.executionMode === 'LIVE') {
      const liveRes = await sahi.placeLiveOrder({
        symbol: `${rawInst}${affordablePick.strike}${side}`,
        exchange: inst.exchange,
        side: 'BUY',
        qty: affordablePick.qty,
        price: affordablePick.ltp,
      });
      routeNote = liveRes.note;
    }

    const pos = engine.executeOrder(
      rawInst,
      side,
      strategy,
      riskState,
      snapBefore.evaluation.convictionScore,
      routeNote,
      affordablePick.strike,
    );
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    broadcastSnapshot(snap);
    res.json({ ok: Boolean(pos), position: pos, snapshot: snap });
  });

  // Close open position
  app.post('/api/trade/close', (req, res) => {
    const positionId = String(req.body?.positionId ?? '').trim();
    if (!positionId) {
      res.status(400).json({ error: 'positionId is required' });
      return;
    }
    const trade = engine.closePosition(
      positionId,
      'MANUAL',
      journal.getRiskConfig(),
      journal.getRiskState(),
    );
    if (!trade) {
      res.status(404).json({ error: 'Position not found' });
      return;
    }
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    broadcastSnapshot(snap);
    res.json({ ok: true, trade, snapshot: snap });
  });

  // Update Sahi Auth, Strategy, or Risk/AEGIS settings
  app.post('/api/settings', async (req, res) => {
    let sahiMessage = '';
    if (req.body?.sahi && typeof req.body.sahi === 'object') {
      const result = await sahi.configureCredentials({
        baseUrl: typeof req.body.sahi.baseUrl === 'string' ? req.body.sahi.baseUrl : undefined,
        wsUrl: typeof req.body.sahi.wsUrl === 'string' ? req.body.sahi.wsUrl : undefined,
        apiKey: typeof req.body.sahi.apiKey === 'string' ? req.body.sahi.apiKey : undefined,
        accessToken: typeof req.body.sahi.accessToken === 'string' ? req.body.sahi.accessToken : undefined,
        accountLabel: typeof req.body.sahi.accountLabel === 'string' ? req.body.sahi.accountLabel : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.message });
        return;
      }
      sahiMessage = result.message;
    }

    if (req.body?.strategy && typeof req.body.strategy === 'object') {
      const cur = journal.getStrategyConfig();
      const s = req.body.strategy as Partial<StrategyConfig>;
      const next: StrategyConfig = {
        executionMode: s.executionMode === 'LIVE' ? 'LIVE' : s.executionMode === 'PAPER' ? 'PAPER' : cur.executionMode,
        autoExecute: typeof s.autoExecute === 'boolean' ? s.autoExecute : cur.autoExecute,
        minConvictionScore: typeof s.minConvictionScore === 'number' ? Math.min(9.5, Math.max(4, s.minConvictionScore)) : cur.minConvictionScore,
        fixedSlPct: typeof s.fixedSlPct === 'number' ? Math.min(40, Math.max(3, s.fixedSlPct)) : cur.fixedSlPct,
        trailingSlPct: typeof s.trailingSlPct === 'number' ? Math.min(30, Math.max(2, s.trailingSlPct)) : cur.trailingSlPct,
        catastropheSlPct: typeof s.catastropheSlPct === 'number' ? Math.min(60, Math.max(10, s.catastropheSlPct)) : cur.catastropheSlPct,
        wickProtectionSec: typeof s.wickProtectionSec === 'number' ? Math.min(120, Math.max(0, s.wickProtectionSec)) : cur.wickProtectionSec,
        minScalpHoldSec: typeof s.minScalpHoldSec === 'number' ? Math.min(600, Math.max(0, s.minScalpHoldSec)) : cur.minScalpHoldSec,
        targetPct: typeof s.targetPct === 'number' ? Math.min(100, Math.max(5, s.targetPct)) : cur.targetPct,
        lotsPerTrade: typeof s.lotsPerTrade === 'number' ? Math.min(20, Math.max(1, Math.floor(s.lotsPerTrade))) : cur.lotsPerTrade,
        blockDeadCatBounce: typeof s.blockDeadCatBounce === 'boolean' ? s.blockDeadCatBounce : cur.blockDeadCatBounce,
      };
      journal.saveStrategyConfig(next);
    }

    if (req.body?.risk && typeof req.body.risk === 'object') {
      const cur = journal.getRiskConfig();
      const r = req.body.risk as Partial<RiskConfig>;
      const next: RiskConfig = {
        startingCapital: typeof r.startingCapital === 'number' ? Math.max(1000, r.startingCapital) : cur.startingCapital,
        dailyLossLimitInr: typeof r.dailyLossLimitInr === 'number' ? Math.max(100, r.dailyLossLimitInr) : cur.dailyLossLimitInr,
        maxTradesPerDay: typeof r.maxTradesPerDay === 'number' ? Math.min(50, Math.max(1, Math.floor(r.maxTradesPerDay))) : cur.maxTradesPerDay,
        maxConsecutiveLosses: typeof r.maxConsecutiveLosses === 'number' ? Math.min(10, Math.max(1, Math.floor(r.maxConsecutiveLosses))) : cur.maxConsecutiveLosses,
        cooldownAfterLossSec: typeof r.cooldownAfterLossSec === 'number' ? Math.min(1800, Math.max(0, Math.floor(r.cooldownAfterLossSec))) : cur.cooldownAfterLossSec,
        killSwitch: typeof r.killSwitch === 'boolean' ? r.killSwitch : cur.killSwitch,
      };
      journal.saveRiskConfig(next);
      if (next.startingCapital !== cur.startingCapital) {
        const rs = journal.getRiskState();
        rs.carryForwardCapital = next.startingCapital + journal.getTotalRealizedPnl();
        journal.saveRiskState(rs);
      }
    }

    engine.logTelemetry('Chronicler', 'INFO', sahiMessage || 'Desk Strategy & AEGIS Risk settings persisted to SQLite.');
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    broadcastSnapshot(snap);
    res.json({ ok: true, message: sahiMessage || 'Settings saved', snapshot: snap });
  });

  // Guardian Reset Streak
  app.post('/api/guardian/reset-streak', (_req, res) => {
    engine.resetGuardianStreak();
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    broadcastSnapshot(snap);
    res.json({ ok: true, snapshot: snap });
  });

  // Guardian Kill Switch toggle
  app.post('/api/guardian/kill-switch', (req, res) => {
    const risk = journal.getRiskConfig();
    risk.killSwitch = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !risk.killSwitch;
    journal.saveRiskConfig(risk);
    engine.logTelemetry(
      'Guardian',
      risk.killSwitch ? 'VETO' : 'INFO',
      risk.killSwitch ? 'AEGIS KILL SWITCH ENGAGED — All entries blocked.' : 'AEGIS Kill Switch released.',
    );
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    broadcastSnapshot(snap);
    res.json({ ok: true, killSwitch: risk.killSwitch, snapshot: snap });
  });

  // A/B/C/D Backtester
  app.post('/api/backtest', (req, res) => {
    const raw = String(req.body?.instrumentId ?? engine.getActiveInstrument()).toUpperCase() as InstrumentId;
    const instId = VALID_INSTRUMENTS.has(raw) ? raw : engine.getActiveInstrument();
    const variants = engine.runBacktestABCD(instId);
    engine.logTelemetry('Chronicler', 'INFO', `Ran A/B/C/D Backtest on ${instId}: Variant D Sharpe ${variants[3].sharpe}`);
    res.json({ ok: true, instrumentId: instId, variants });
  });

  // Swarm Console Q&A
  app.post('/api/swarm/ask', async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required' });
      return;
    }
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    const reply = await askSwarmConsole(prompt, snap);
    engine.logTelemetry(reply.agent, 'INFO', `Swarm Q: "${prompt.slice(0, 48)}"`);
    res.json(reply);
  });

  // Test Toast + Chime trigger
  app.post('/api/toast/test', (_req, res) => {
    const alert = engine.triggerTestAlert();
    const snap = engine.getCurrentSnapshot(sahi.getStatus());
    broadcastSnapshot(snap);
    res.json({ ok: true, alert, snapshot: snap });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Synthetic Edge Pro — UltrasonicOS 7-Agent Desk listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
