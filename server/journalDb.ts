import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type {
  RiskConfig,
  StrategyConfig,
  TelemetryEvent,
  TradeRecord,
} from '../src/types/trading.ts';

const CAPITAL_PROFILE_VERSION = '3000_OTM_V1';

const DEFAULT_STRATEGY: StrategyConfig = {
  executionMode: 'PAPER',
  autoExecute: true,
  minConvictionScore: 7.4,
  fixedSlPct: 12,
  trailingSlPct: 8,
  catastropheSlPct: 24,
  wickProtectionSec: 18,
  minScalpHoldSec: 180,
  targetPct: 22,
  lotsPerTrade: 1,
  blockDeadCatBounce: true,
};

const DEFAULT_RISK: RiskConfig = {
  startingCapital: 3000,
  dailyLossLimitInr: 750,
  maxTradesPerDay: 10,
  maxConsecutiveLosses: 3,
  cooldownAfterLossSec: 120,
  killSwitch: false,
};

export interface PersistedRiskState {
  carryForwardCapital: number;
  tradesToday: number;
  consecutiveLosses: number;
  cooldownUntilMs: number;
}

export class UltrasonicJournalDb {
  private sql: SqlJsStatic | null = null;
  private db: Database | null = null;
  private dbFilePath: string;
  private ready = false;

  constructor(configuredPath?: string) {
    const baseDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
    const candidate = configuredPath
      ? path.resolve(process.cwd(), configuredPath)
      : path.join(baseDir, 'ultrasonic_journal.sqlite');

    // Confine DB path strictly inside workspace directory
    const workspaceRoot = path.resolve(process.cwd());
    if (!candidate.startsWith(workspaceRoot + path.sep)) {
      this.dbFilePath = path.join(baseDir, 'ultrasonic_journal.sqlite');
    } else {
      const parentDir = path.dirname(candidate);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      this.dbFilePath = candidate;
    }
  }

  async init(): Promise<void> {
    if (this.ready) return;
    this.sql = await initSqlJs();

    if (fs.existsSync(this.dbFilePath)) {
      const fileBuffer = fs.readFileSync(this.dbFilePath);
      this.db = new this.sql.Database(fileBuffer);
    } else {
      this.db = new this.sql.Database();
    }

    this.createSchema();
    this.migrateTo3000CapitalIfLegacy();
    this.seedIfEmpty();
    this.persistToDisk();
    this.ready = true;
  }

  private getDb(): Database {
    if (!this.db) {
      throw new Error('UltrasonicJournalDb not initialized');
    }
    return this.db;
  }

  private createSchema(): void {
    const db = this.getDb();
    db.run(`
      CREATE TABLE IF NOT EXISTS trades (
        id TEXT PRIMARY KEY,
        instrument_id TEXT NOT NULL,
        symbol TEXT NOT NULL,
        side TEXT NOT NULL,
        strike REAL NOT NULL,
        qty INTEGER NOT NULL,
        entry_price REAL NOT NULL,
        exit_price REAL NOT NULL,
        gross_pnl REAL NOT NULL DEFAULT 0,
        charges REAL NOT NULL DEFAULT 30,
        pnl REAL NOT NULL,
        pnl_pct REAL NOT NULL,
        exit_reason TEXT NOT NULL,
        opened_at TEXT NOT NULL,
        closed_at TEXT NOT NULL,
        mode TEXT NOT NULL,
        conviction_score REAL NOT NULL,
        notes TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS telemetry_log (
        id TEXT PRIMARY KEY,
        time TEXT NOT NULL,
        agent TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL
      );
    `);

    // Safe migration for pre-existing SQLite files created before charges/gross_pnl columns
    const colInfo = db.exec('PRAGMA table_info(trades)');
    const existingCols = new Set(
      (colInfo[0]?.values ?? []).map((row) => String(row[1])),
    );
    if (!existingCols.has('gross_pnl')) {
      db.run('ALTER TABLE trades ADD COLUMN gross_pnl REAL NOT NULL DEFAULT 0');
      db.run('UPDATE trades SET gross_pnl = pnl + 30 WHERE gross_pnl = 0');
    }
    if (!existingCols.has('charges')) {
      db.run('ALTER TABLE trades ADD COLUMN charges REAL NOT NULL DEFAULT 30');
    }
  }

  /**
   * One-time migration from legacy ₹5,00,000 profile to ₹3,000 OTM budget-aware profile.
   */
  private migrateTo3000CapitalIfLegacy(): void {
    const db = this.getDb();
    const version = this.getJson<string>('capital_profile_version');
    if (version === CAPITAL_PROFILE_VERSION) return;

    const existingRisk = this.getJson<RiskConfig>('risk_config');
    if (existingRisk && existingRisk.startingCapital >= 50000) {
      db.run('DELETE FROM trades');
      this.setJson('strategy_config', {
        ...(this.getJson<StrategyConfig>('strategy_config') ?? DEFAULT_STRATEGY),
        lotsPerTrade: 1,
      });
      this.setJson('risk_config', { ...DEFAULT_RISK });
    }
    this.setJson('capital_profile_version', CAPITAL_PROFILE_VERSION);
  }

  private seedIfEmpty(): void {
    const db = this.getDb();
    const res = db.exec('SELECT COUNT(*) as cnt FROM trades');
    const count = Number(res[0]?.values?.[0]?.[0] ?? 0);

    if (count === 0) {
      const now = Date.now();
      const seedTrades: TradeRecord[] = [
        {
          id: 'TRD-8801',
          instrumentId: 'NIFTY',
          symbol: 'NIFTY 25000 CE',
          side: 'CE',
          strike: 25000,
          qty: 75,
          entryPrice: 32.4,
          exitPrice: 35.6,
          grossPnl: 240,
          charges: 30,
          pnl: 210,
          pnlPct: 8.64,
          exitReason: 'TARGET',
          openedAt: new Date(now - 48 * 60_000).toISOString(),
          closedAt: new Date(now - 40 * 60_000).toISOString(),
          mode: 'PAPER',
          convictionScore: 8.6,
          notes: 'OTM +3 within ₹3,000 budget (₹2,430 deployed) · Charges ₹30 (10+10+10)',
        },
        {
          id: 'TRD-8802',
          instrumentId: 'SENSEX',
          symbol: 'SENSEX 81700 CE',
          side: 'CE',
          strike: 81700,
          qty: 20,
          entryPrice: 112.0,
          exitPrice: 103.0,
          grossPnl: -180,
          charges: 30,
          pnl: -210,
          pnlPct: -9.38,
          exitReason: 'FIXED_SL',
          openedAt: new Date(now - 24 * 60_000).toISOString(),
          closedAt: new Date(now - 18 * 60_000).toISOString(),
          mode: 'PAPER',
          convictionScore: 7.6,
          notes: 'OTM +2 stopped after wick delay (₹2,240 deployed) · Charges ₹30 (10+10+10)',
        },
      ];

      for (const t of seedTrades) {
        this.insertTradeInternal(t);
      }

      const realized = seedTrades.reduce((acc, t) => acc + t.pnl, 0);
      this.setJson('strategy_config', DEFAULT_STRATEGY);
      this.setJson('risk_config', DEFAULT_RISK);
      this.setJson('capital_profile_version', CAPITAL_PROFILE_VERSION);
      this.setJson('risk_state', {
        carryForwardCapital: DEFAULT_RISK.startingCapital + realized,
        tradesToday: seedTrades.length,
        consecutiveLosses: 0,
        cooldownUntilMs: 0,
      } satisfies PersistedRiskState);
    }
  }

  private insertTradeInternal(t: TradeRecord): void {
    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO trades (
        id, instrument_id, symbol, side, strike, qty,
        entry_price, exit_price, gross_pnl, charges, pnl, pnl_pct, exit_reason,
        opened_at, closed_at, mode, conviction_score, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    try {
      stmt.run([
        t.id,
        t.instrumentId,
        t.symbol,
        t.side,
        t.strike,
        t.qty,
        t.entryPrice,
        t.exitPrice,
        t.grossPnl,
        t.charges,
        t.pnl,
        t.pnlPct,
        t.exitReason,
        t.openedAt,
        t.closedAt,
        t.mode,
        t.convictionScore,
        t.notes,
      ]);
    } finally {
      stmt.free();
    }
  }

  recordTrade(t: TradeRecord): void {
    this.insertTradeInternal(t);
    this.persistToDisk();
  }

  getRecentTrades(limit = 20): TradeRecord[] {
    const db = this.getDb();
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const stmt = db.prepare(`
      SELECT id, instrument_id, symbol, side, strike, qty,
             entry_price, exit_price, gross_pnl, charges, pnl, pnl_pct, exit_reason,
             opened_at, closed_at, mode, conviction_score, notes
      FROM trades
      ORDER BY closed_at DESC
      LIMIT ?
    `);
    const rows: TradeRecord[] = [];
    try {
      stmt.bind([safeLimit]);
      while (stmt.step()) {
        const r = stmt.getAsObject();
        const charges = Number(r.charges ?? 30);
        const pnl = Number(r.pnl);
        const grossPnl = Number(r.gross_pnl ?? pnl + charges);
        rows.push({
          id: String(r.id),
          instrumentId: String(r.instrument_id) as TradeRecord['instrumentId'],
          symbol: String(r.symbol),
          side: String(r.side) as 'CE' | 'PE',
          strike: Number(r.strike),
          qty: Number(r.qty),
          entryPrice: Number(r.entry_price),
          exitPrice: Number(r.exit_price),
          grossPnl,
          charges,
          pnl,
          pnlPct: Number(r.pnl_pct),
          exitReason: String(r.exit_reason) as TradeRecord['exitReason'],
          openedAt: String(r.opened_at),
          closedAt: String(r.closed_at),
          mode: String(r.mode) as 'PAPER' | 'LIVE',
          convictionScore: Number(r.conviction_score),
          notes: String(r.notes),
        });
      }
    } finally {
      stmt.free();
    }
    return rows;
  }

  getTotalRealizedPnl(): number {
    const db = this.getDb();
    const res = db.exec('SELECT COALESCE(SUM(pnl), 0) FROM trades');
    return Number(res[0]?.values?.[0]?.[0] ?? 0);
  }

  getTotalCharges(): number {
    const db = this.getDb();
    const res = db.exec('SELECT COALESCE(SUM(charges), 0) FROM trades');
    return Number(res[0]?.values?.[0]?.[0] ?? 0);
  }

  getTotalTradeCount(): number {
    const db = this.getDb();
    const res = db.exec('SELECT COUNT(*) FROM trades');
    return Number(res[0]?.values?.[0]?.[0] ?? 0);
  }

  /**
   * Computes exact closed trade count and cumulative service charges for the given IST day window.
   */
  getDailyTradeChargeStats(startIsoUtc: string, endIsoUtc: string): {
    closedTradesToday: number;
    chargesToday: number;
  } {
    const db = this.getDb();
    const stmt = db.prepare(`
      SELECT COUNT(*) as cnt, COALESCE(SUM(charges), 0) as total_charges
      FROM trades
      WHERE closed_at >= ? AND closed_at < ?
    `);
    try {
      stmt.bind([startIsoUtc, endIsoUtc]);
      if (stmt.step()) {
        const row = stmt.getAsObject();
        return {
          closedTradesToday: Number(row.cnt ?? 0),
          chargesToday: Number(row.total_charges ?? 0),
        };
      }
      return { closedTradesToday: 0, chargesToday: 0 };
    } finally {
      stmt.free();
    }
  }

  appendTelemetry(ev: TelemetryEvent): void {
    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO telemetry_log (id, time, agent, level, message)
      VALUES (?, ?, ?, ?, ?)
    `);
    try {
      stmt.run([ev.id, ev.time, ev.agent, ev.level, ev.message]);
    } finally {
      stmt.free();
    }
    // Trim old rows keeping last 120
    db.run(`
      DELETE FROM telemetry_log
      WHERE id NOT IN (SELECT id FROM telemetry_log ORDER BY rowid DESC LIMIT 120)
    `);
  }

  getTelemetry(limit = 28): TelemetryEvent[] {
    const db = this.getDb();
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const stmt = db.prepare(`
      SELECT id, time, agent, level, message
      FROM telemetry_log
      ORDER BY rowid DESC
      LIMIT ?
    `);
    const out: TelemetryEvent[] = [];
    try {
      stmt.bind([safeLimit]);
      while (stmt.step()) {
        const r = stmt.getAsObject();
        out.push({
          id: String(r.id),
          time: String(r.time),
          agent: String(r.agent),
          level: String(r.level) as TelemetryEvent['level'],
          message: String(r.message),
        });
      }
    } finally {
      stmt.free();
    }
    return out;
  }

  getStrategyConfig(): StrategyConfig {
    return this.getJson<StrategyConfig>('strategy_config') ?? { ...DEFAULT_STRATEGY };
  }

  saveStrategyConfig(cfg: StrategyConfig): void {
    this.setJson('strategy_config', cfg);
    this.persistToDisk();
  }

  getRiskConfig(): RiskConfig {
    return this.getJson<RiskConfig>('risk_config') ?? { ...DEFAULT_RISK };
  }

  saveRiskConfig(cfg: RiskConfig): void {
    this.setJson('risk_config', cfg);
    this.persistToDisk();
  }

  getRiskState(): PersistedRiskState {
    const risk = this.getRiskConfig();
    const realized = this.getTotalRealizedPnl();
    return (
      this.getJson<PersistedRiskState>('risk_state') ?? {
        carryForwardCapital: risk.startingCapital + realized,
        tradesToday: 0,
        consecutiveLosses: 0,
        cooldownUntilMs: 0,
      }
    );
  }

  saveRiskState(state: PersistedRiskState): void {
    this.setJson('risk_state', state);
    this.persistToDisk();
  }

  private getJson<T>(key: string): T | null {
    const db = this.getDb();
    const stmt = db.prepare('SELECT value FROM kv_store WHERE key = ?');
    try {
      stmt.bind([key]);
      if (stmt.step()) {
        const r = stmt.getAsObject();
        return JSON.parse(String(r.value)) as T;
      }
      return null;
    } finally {
      stmt.free();
    }
  }

  private setJson(key: string, val: unknown): void {
    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO kv_store (key, value, updated_at)
      VALUES (?, ?, ?)
    `);
    try {
      stmt.run([key, JSON.stringify(val), new Date().toISOString()]);
    } finally {
      stmt.free();
    }
  }

  persistToDisk(): void {
    if (!this.db) return;
    try {
      const data = this.db.export();
      fs.writeFileSync(this.dbFilePath, Buffer.from(data));
    } catch {
      // Keep running in-memory if disk write fails transiently
    }
  }
}
