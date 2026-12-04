import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computePutCallParitySynthetic,
  evaluate_seven_agents,
  UltrasonicTradingEngine,
} from './marketEngine.ts';
import { UltrasonicJournalDb } from './journalDb.ts';
import { validateSahiUrl } from './sahiClient.ts';

test('Put-Call Parity synthetic future computes K + C - P accurately across 5 strikes', () => {
  const strikes = [24700, 24750, 24800, 24850, 24900].map((k) => {
    const spot = 24800;
    const targetSyn = 24815;
    const peLtp = Math.max(20, k - targetSyn + 100);
    const ceLtp = targetSyn - k + peLtp;
    return {
      strike: k,
      ceLtp,
      peLtp,
      ceBid: ceLtp - 0.5,
      ceAsk: ceLtp + 0.5,
      peBid: peLtp - 0.5,
      peAsk: peLtp + 0.5,
      ceOi: 500000,
      peOi: 650000,
      ceOiChange: 10000,
      peOiChange: 25000,
      ceIv: 13.5,
      peIv: 13.8,
      syntheticFuture: k + ceLtp - peLtp,
      basis: k + ceLtp - peLtp - spot,
    };
  });

  const res = computePutCallParitySynthetic(strikes);
  assert.equal(res.weightedSyntheticFuture, 24815);
  assert.equal(res.crossStrikeAgreementPct, 100);
});

test('evaluate_seven_agents returns 7 agents, blocks dead-cat bounce traps, and honors AEGIS Kill Switch', async () => {
  const db = new UltrasonicJournalDb('./data/test_ultrasonic_journal.sqlite');
  await db.init();
  const engine = new UltrasonicTradingEngine(db);
  const sahiStatus = {
    apiOnline: true,
    authenticated: false,
    feedMode: 'SYNTHETIC_REALTIME' as const,
    feedHealthPct: 97,
    wsLatencyMs: 18,
    baseUrl: 'https://api.sahi.com/v1',
    accountLabel: 'Test Desk',
  };

  const snap = engine.getCurrentSnapshot(sahiStatus);
  assert.equal(snap.evaluation.agents.length, 7);
  assert.deepEqual(
    snap.evaluation.agents.map((a) => a.id),
    ['scout', 'cartographer', 'hunter', 'analyst', 'guardian', 'executioner', 'chronicler'],
  );

  // Dead-cat bounce trap must trigger VETO
  const trapInst = structuredClone(snap.instruments.NIFTY);
  trapInst.smc.deadCatBounceTrap = true;
  const trapEval = evaluate_seven_agents(
    trapInst,
    snap.strategy,
    snap.risk,
    db.getRiskState(),
    0,
    [],
    sahiStatus,
  );
  assert.equal(trapEval.coreState, 'VETO');
  assert.equal(trapEval.action, 'VETO');

  // AEGIS Kill Switch must trigger VETO
  const killRisk = { ...snap.risk, killSwitch: true };
  const killEval = evaluate_seven_agents(
    snap.instruments.NIFTY,
    snap.strategy,
    killRisk,
    db.getRiskState(),
    0,
    [],
    sahiStatus,
  );
  assert.equal(killEval.guardianCheck.allowed, false);
  assert.equal(killEval.coreState, 'VETO');
});

test('validateSahiUrl blocks SSRF private/loopback targets and allows official Sahi host', () => {
  assert.equal(validateSahiUrl('https://api.sahi.com/v1', 'https:'), 'https://api.sahi.com/v1');
  assert.throws(() => validateSahiUrl('https://127.0.0.1/v1', 'https:'));
  assert.throws(() => validateSahiUrl('https://169.254.169.254/latest', 'https:'));
  assert.throws(() => validateSahiUrl('http://api.sahi.com/v1', 'https:'));
});

test('Consolidating markets are strictly blocked and 5-market scanner picks non-consolidating trending market regardless of open tab', async () => {
  const db = new UltrasonicJournalDb('./data/test_ultrasonic_scanner.sqlite');
  await db.init();
  const engine = new UltrasonicTradingEngine(db);
  const sahiStatus = {
    apiOnline: true,
    authenticated: false,
    feedMode: 'SYNTHETIC_REALTIME' as const,
    feedHealthPct: 97,
    wsLatencyMs: 16,
    baseUrl: 'https://api.sahi.com/v1',
    accountLabel: 'Test Desk',
  };

  // Keep NIFTY open (starts consolidating)
  engine.setActiveInstrument('NIFTY');
  const snap = engine.getCurrentSnapshot(sahiStatus);

  // NIFTY is consolidating so it MUST NOT trigger BUY_CE or BUY_PE
  assert.equal(snap.instruments.NIFTY.regime.isConsolidating, true);
  assert.equal(snap.evaluation.action, 'HOLD');

  // Best instrument picked by 5-market scanner must NOT be a consolidating market
  assert.equal(snap.instruments[snap.bestInstrument].regime.isConsolidating, false);
  assert.notEqual(snap.bestInstrument, 'NIFTY');
  assert.equal(snap.marketScanner.length, 5);
});

test('Every executed round-trip trade deducts exactly ₹30 (₹10 Buy + ₹10 Sell + ₹10 Tax)', async () => {
  const db = new UltrasonicJournalDb('./data/test_ultrasonic_charges.sqlite');
  await db.init();
  const engine = new UltrasonicTradingEngine(db);
  const strategy = db.getStrategyConfig();
  const risk = db.getRiskConfig();
  let riskState = db.getRiskState();

  // Free seeded initial position so full ₹3,000 capital is available
  const initialSnap = engine.getCurrentSnapshot({
    apiOnline: true,
    authenticated: false,
    feedMode: 'SYNTHETIC_REALTIME',
    feedHealthPct: 97,
    wsLatencyMs: 16,
    baseUrl: 'https://api.sahi.com/v1',
    accountLabel: 'Test Desk',
  });
  for (const p of initialSnap.positions) {
    engine.closePosition(p.id, 'MANUAL', risk, riskState);
    riskState = db.getRiskState();
  }

  const chargesBefore = db.getTotalCharges();
  const pos = engine.executeOrder('NIFTY', 'CE', strategy, riskState, 8.6, 'Charge Test');
  assert.ok(pos);
  assert.equal(pos.estCharges, 30);
  assert.equal(pos.unrealizedPnl, -30);

  const trade = engine.closePosition(pos.id, 'MANUAL', risk, riskState);
  assert.ok(trade);
  assert.equal(trade.charges, 30);
  assert.equal(trade.pnl, trade.grossPnl - 30);
  assert.equal(db.getTotalCharges(), chargesBefore + 30);

  const afterSnap = engine.getCurrentSnapshot({
    apiOnline: true,
    authenticated: false,
    feedMode: 'SYNTHETIC_REALTIME',
    feedHealthPct: 97,
    wsLatencyMs: 16,
    baseUrl: 'https://api.sahi.com/v1',
    accountLabel: 'Test Desk',
  });
  assert.equal(
    afterSnap.serviceCharges.buyBrokerageInr +
      afterSnap.serviceCharges.sellBrokerageInr +
      afterSnap.serviceCharges.taxesInr,
    afterSnap.serviceCharges.dailyTotalChargesInr,
  );
  assert.equal(
    afterSnap.serviceCharges.dailyTotalChargesInr,
    afterSnap.serviceCharges.todayTotalTrades * 30,
  );
});

test('₹3,000 capital automatically selects affordable OTM strikes and blocks trades exceeding remaining budget', async () => {
  const db = new UltrasonicJournalDb('./data/test_ultrasonic_budget_3000.sqlite');
  await db.init();
  const engine = new UltrasonicTradingEngine(db);
  const strategy = db.getStrategyConfig();
  const risk = db.getRiskConfig();
  let riskState = db.getRiskState();

  assert.equal(risk.startingCapital, 3000);
  assert.equal(riskState.carryForwardCapital, 3000);

  const snap = engine.getCurrentSnapshot({
    apiOnline: true,
    authenticated: false,
    feedMode: 'SYNTHETIC_REALTIME',
    feedHealthPct: 97,
    wsLatencyMs: 16,
    baseUrl: 'https://api.sahi.com/v1',
    accountLabel: 'Test Desk',
  });

  // Initial seeded position must already fit strictly inside ₹3,000 (including ₹30 charges)
  assert.ok(snap.positions.length >= 1);
  const seeded = snap.positions[0];
  assert.ok(seeded.entryPrice * seeded.qty + 30 <= 3000);
  assert.ok(seeded.moneyness.startsWith('OTM') || seeded.moneyness === 'ATM');

  // With most of ₹3,000 already deployed, opening another trade exceeding remaining free capital must be blocked
  const blocked = engine.executeOrder('NIFTY', 'CE', strategy, riskState, 8.8, 'Over Budget Test');
  assert.equal(blocked, null);

  // Close seeded position -> full capital freed -> NIFTY CE must automatically choose an affordable OTM strike within budget
  engine.closePosition(seeded.id, 'MANUAL', risk, riskState);
  riskState = db.getRiskState();
  const niftyPos = engine.executeOrder('NIFTY', 'CE', strategy, riskState, 8.8, 'OTM Fit Test');
  assert.ok(niftyPos);
  assert.ok(niftyPos.moneyness.startsWith('OTM'));
  assert.ok(niftyPos.entryPrice * niftyPos.qty + 30 <= riskState.carryForwardCapital);
});
