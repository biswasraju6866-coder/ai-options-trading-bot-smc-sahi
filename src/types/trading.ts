export type InstrumentId = 'NIFTY' | 'BANKNIFTY' | 'SENSEX' | 'GOLD' | 'SILVER';

export type ExchangeCode = 'NFO' | 'BFO' | 'MCX';

export type CoreState = 'SCANNING' | 'CE_BUY' | 'PE_BUY' | 'VETO';

export type MarketRegimeType =
  | 'TRENDING_UP'
  | 'TRENDING_DOWN'
  | 'SWEEP_REVERSAL'
  | 'CONSOLIDATING';

export type AgentStatus = 'NOMINAL' | 'ACTIVE' | 'CAUTION' | 'VETO';

export type AgentId =
  | 'scout'
  | 'cartographer'
  | 'hunter'
  | 'analyst'
  | 'guardian'
  | 'executioner'
  | 'chronicler';

export interface StrikeQuote {
  strike: number;
  ceLtp: number;
  peLtp: number;
  ceBid: number;
  ceAsk: number;
  peBid: number;
  peAsk: number;
  ceOi: number;
  peOi: number;
  ceOiChange: number;
  peOiChange: number;
  ceIv: number;
  peIv: number;
  syntheticFuture: number;
  basis: number;
}

export interface SmcCandle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  tag: 'HH' | 'HL' | 'LH' | 'LL' | 'BOS' | 'CHoCH' | 'ENGULF' | 'BSL' | 'SSL' | null;
}

export interface InstrumentSnapshot {
  id: InstrumentId;
  name: string;
  exchange: ExchangeCode;
  contractType: 'OPTIDX' | 'FUTBLN + OPTFUT';
  sessionWindow: string;
  sessionActive: boolean;
  spot: number;
  open: number;
  prevClose: number;
  changePct: number;
  vwap: number;
  sparkline: number[];
  syntheticFuture: number;
  syntheticBasis: number;
  atmStrike: number;
  strikeStep: number;
  lotSize: number;
  tickLatencyMs: number;
  strikes: StrikeQuote[];
  momentum: {
    s5: number;
    s15: number;
    s60: number;
    crossStrikeAgreement: number;
    spotConfirmed: boolean;
  };
  orderFlow: {
    cePct: number;
    pePct: number;
    relativeSpreadRatio: number;
    absorptionDetected: boolean;
    buyWallTrap: boolean;
    netDelta: number;
  };
  oiProfile: {
    pcr: number;
    oiTrend: 'BULLISH_BUILDUP' | 'BEARISH_BUILDUP' | 'SHORT_COVERING' | 'LONG_UNWINDING' | 'NEUTRAL';
    maxPain: number;
    callWall: number;
    putWall: number;
  };
  smc: {
    tf3mStructure: 'HH/HL Bullish' | 'LH/LL Bearish' | 'Range Sweep';
    tf15mStructure: 'HTF Bullish BOS' | 'HTF Bearish BOS' | 'HTF CHoCH Shift';
    bos: boolean;
    choch: boolean;
    engulfing: 'BULLISH' | 'BEARISH' | 'NONE';
    bslSweep: boolean;
    sslSweep: boolean;
    deadCatBounceTrap: boolean;
    upperBsl: number;
    lowerSsl: number;
    candles3m: SmcCandle[];
    candles15m: SmcCandle[];
  };
  regime: {
    type: MarketRegimeType;
    label: string;
    isConsolidating: boolean;
    efficiencyRatio: number;
    rangeCompression: number;
  };
  confluenceScore: number;
  directionBias: 'CE' | 'PE' | 'NEUTRAL';
}

export interface AgentEvaluation {
  id: AgentId;
  name: string;
  role: string;
  status: AgentStatus;
  confidencePct: number;
  summary: string;
  metricLabel: string;
  metricValue: string;
}

export interface OptionPick {
  symbol: string;
  instrumentId: InstrumentId;
  strike: number;
  side: 'CE' | 'PE';
  ltp: number;
  scorePct: number;
  edge: string;
  delta: number;
  iv: number;
  moneyness: string;
  lotCostInr: number;
  affordable: boolean;
}

export interface LiquidityMap {
  upperBsl: number;
  lowerSsl: number;
  callResistance: number;
  putSupport: number;
  maxPain: number;
  spot: number;
  sweepZone: string;
}

export interface GuardianCheck {
  allowed: boolean;
  killSwitch: boolean;
  dailyLossUsedPct: number;
  dailyLossLimitInr: number;
  tradesToday: number;
  maxTradesPerDay: number;
  consecutiveLosses: number;
  maxConsecutiveLosses: number;
  cooldownRemainingSec: number;
  reason: string;
}

export interface SevenAgentResult {
  timestamp: string;
  instrumentId: InstrumentId;
  coreState: CoreState;
  action: 'BUY_CE' | 'BUY_PE' | 'HOLD' | 'VETO';
  convictionScore: number;
  convictionPct: number;
  whyThisTrade: string;
  invalidationConditions: string[];
  confluenceDrivers: string[];
  agents: AgentEvaluation[];
  topOptionPicks: OptionPick[];
  liquidityMap: LiquidityMap;
  guardianCheck: GuardianCheck;
  healthPct: number;
  healthChecks: { label: string; ok: boolean; value: string }[];
}

export interface PositionRecord {
  id: string;
  instrumentId: InstrumentId;
  symbol: string;
  side: 'CE' | 'PE';
  strike: number;
  qty: number;
  lots: number;
  entryPrice: number;
  currentPrice: number;
  peakPrice: number;
  fixedSl: number;
  trailingSl: number;
  catastropheSl: number;
  targetPrice: number;
  openedAt: number;
  minHoldUntil: number;
  wickProtectUntil: number;
  grossUnrealizedPnl: number;
  estCharges: number;
  unrealizedPnl: number;
  mode: 'PAPER' | 'LIVE';
  convictionScore: number;
  moneyness: string;
}

export interface TradeRecord {
  id: string;
  instrumentId: InstrumentId;
  symbol: string;
  side: 'CE' | 'PE';
  strike: number;
  qty: number;
  entryPrice: number;
  exitPrice: number;
  grossPnl: number;
  charges: number;
  pnl: number;
  pnlPct: number;
  exitReason: 'TARGET' | 'TRAILING_SL' | 'FIXED_SL' | 'CATASTROPHE_SL' | 'MANUAL' | 'KILL_SWITCH';
  openedAt: string;
  closedAt: string;
  mode: 'PAPER' | 'LIVE';
  convictionScore: number;
  notes: string;
}

export interface StrategyConfig {
  executionMode: 'PAPER' | 'LIVE';
  autoExecute: boolean;
  minConvictionScore: number;
  fixedSlPct: number;
  trailingSlPct: number;
  catastropheSlPct: number;
  wickProtectionSec: number;
  minScalpHoldSec: number;
  targetPct: number;
  lotsPerTrade: number;
  blockDeadCatBounce: boolean;
}

export interface RiskConfig {
  startingCapital: number;
  dailyLossLimitInr: number;
  maxTradesPerDay: number;
  maxConsecutiveLosses: number;
  cooldownAfterLossSec: number;
  killSwitch: boolean;
}

export interface SahiStatus {
  apiOnline: boolean;
  authenticated: boolean;
  feedMode: 'SAHI_WS_LIVE' | 'SYNTHETIC_REALTIME';
  feedHealthPct: number;
  wsLatencyMs: number;
  baseUrl: string;
  accountLabel: string;
}

export interface BacktestVariant {
  code: 'A' | 'B' | 'C' | 'D';
  name: string;
  description: string;
  trades: number;
  winRatePct: number;
  netPnlInr: number;
  profitFactor: number;
  maxDrawdownPct: number;
  sharpe: number;
}

export interface TelemetryEvent {
  id: string;
  time: string;
  agent: string;
  level: 'INFO' | 'SIGNAL' | 'WARN' | 'EXEC' | 'VETO';
  message: string;
}

export interface AlertEvent {
  id: string;
  type: 'ENTRY' | 'EXIT' | 'VETO' | 'TEST';
  title: string;
  body: string;
  pnl?: number;
  timestamp: string;
}

export interface MarketScanItem {
  instrumentId: InstrumentId;
  regime: MarketRegimeType;
  isConsolidating: boolean;
  action: 'BUY_CE' | 'BUY_PE' | 'HOLD' | 'VETO';
  convictionScore: number;
  tradeable: boolean;
  withinBudget: boolean;
  affordableStrike: string | null;
  affordableCostInr: number | null;
  reason: string;
}

export interface ServiceChargeSummary {
  istDate: string;
  perTradeRateInr: number;
  todayClosedTrades: number;
  openPositionsCount: number;
  todayTotalTrades: number;
  dailyRealizedChargesInr: number;
  openEstChargesInr: number;
  dailyTotalChargesInr: number;
  buyBrokerageInr: number;
  sellBrokerageInr: number;
  taxesInr: number;
  allTimeClosedTrades: number;
  allTimeChargesInr: number;
}

export interface DeskSnapshot {
  serverTimeIst: string;
  activeInstrument: InstrumentId;
  bestInstrument: InstrumentId;
  marketScanner: MarketScanItem[];
  sahi: SahiStatus;
  capital: {
    startingCapital: number;
    carryForwardCapital: number;
    deployedCapital: number;
    availableCapital: number;
    realizedPnl: number;
    unrealizedPnl: number;
    totalChargesPaid: number;
    netPnl: number;
    netPnlPct: number;
  };
  serviceCharges: ServiceChargeSummary;
  instruments: Record<InstrumentId, InstrumentSnapshot>;
  evaluation: SevenAgentResult;
  positions: PositionRecord[];
  recentTrades: TradeRecord[];
  telemetry: TelemetryEvent[];
  strategy: StrategyConfig;
  risk: RiskConfig;
  latestAlert: AlertEvent | null;
}
