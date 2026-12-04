import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { DeskSnapshot } from '../src/types/trading.ts';

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function buildDeterministicSwarmReply(
  prompt: string,
  snapshot: DeskSnapshot,
): { agent: string; answer: string; source: 'ULTRASONIC_ENGINE' } {
  const q = prompt.trim().toLowerCase();
  const inst = snapshot.instruments[snapshot.activeInstrument];
  const ev = snapshot.evaluation;

  if (q === 'why?' || q.includes('why')) {
    return {
      agent: 'Analyst',
      source: 'ULTRASONIC_ENGINE',
      answer: `${ev.whyThisTrade} Invalidations: ${ev.invalidationConditions.join(' | ')}`,
    };
  }

  if (q.includes('liquidity') || q.includes('bsl') || q.includes('ssl') || q.includes('oi')) {
    return {
      agent: 'Cartographer',
      source: 'ULTRASONIC_ENGINE',
      answer: `${inst.id} Liquidity Map — Upper BSL: ${ev.liquidityMap.upperBsl.toFixed(1)}, Lower SSL: ${ev.liquidityMap.lowerSsl.toFixed(1)}, Call Wall: ${ev.liquidityMap.callResistance}, Put Support: ${ev.liquidityMap.putSupport}, Max Pain: ${ev.liquidityMap.maxPain}. Zone: ${ev.liquidityMap.sweepZone} (PCR ${inst.oiProfile.pcr.toFixed(2)}, ${inst.oiProfile.oiTrend.replace('_', ' ')}).`,
    };
  }

  if (q.includes('guardian') || q.includes('risk') || q.includes('aegis') || q.includes('kill')) {
    const g = ev.guardianCheck;
    return {
      agent: 'Guardian',
      source: 'ULTRASONIC_ENGINE',
      answer: `AEGIS Guardian: ${g.reason}. Daily loss used ${g.dailyLossUsedPct.toFixed(1)}% of ₹${g.dailyLossLimitInr.toLocaleString('en-IN')}, Trades ${g.tradesToday}/${g.maxTradesPerDay}, Loss Streak ${g.consecutiveLosses}/${g.maxConsecutiveLosses}, Cooldown ${g.cooldownRemainingSec}s.`,
    };
  }

  if (q.includes('parity') || q.includes('synthetic')) {
    return {
      agent: 'Hunter',
      source: 'ULTRASONIC_ENGINE',
      answer: `${inst.id} Put-Call Parity Synthetic Future: ${inst.syntheticFuture.toFixed(2)} vs Spot ${inst.spot.toFixed(2)} (Basis ${inst.syntheticBasis >= 0 ? '+' : ''}${inst.syntheticBasis.toFixed(2)} pts). Cross-strike agreement: ${inst.momentum.crossStrikeAgreement}% across 5 strikes around ATM ${inst.atmStrike}.`,
    };
  }

  return {
    agent: 'UltrasonicOS Core',
    source: 'ULTRASONIC_ENGINE',
    answer: `${inst.id} [${ev.coreState}] · Conviction ${ev.convictionScore.toFixed(1)}/10 · Spot ${inst.spot.toFixed(1)} · Synth ${inst.syntheticFuture.toFixed(1)} · Flow CE ${inst.orderFlow.cePct}% / PE ${inst.orderFlow.pePct}% · 3m ${inst.smc.tf3mStructure} / 15m ${inst.smc.tf15mStructure}. Top pick: ${ev.topOptionPicks[0]?.symbol ?? 'Scanning'}.`,
  };
}

export async function askSwarmConsole(
  prompt: string,
  snapshot: DeskSnapshot,
): Promise<{ agent: string; answer: string; source: 'GEMINI' | 'ULTRASONIC_ENGINE'; error?: string }> {
  const cleanPrompt = prompt.trim().slice(0, 400);
  const lower = cleanPrompt.toLowerCase();

  // Instant deterministic execution for built-in quick commands
  if (lower === 'why?' || lower === 'liquidity' || lower === 'guardian') {
    return buildDeterministicSwarmReply(cleanPrompt, snapshot);
  }

  const ai = getGeminiClient();
  if (!ai) {
    return buildDeterministicSwarmReply(cleanPrompt, snapshot);
  }

  const inst = snapshot.instruments[snapshot.activeInstrument];
  const ev = snapshot.evaluation;
  const contextBlock = JSON.stringify({
    activeInstrument: inst.id,
    exchange: inst.exchange,
    spot: inst.spot,
    syntheticFuture: inst.syntheticFuture,
    syntheticBasis: inst.syntheticBasis,
    momentum: inst.momentum,
    orderFlow: inst.orderFlow,
    oiProfile: inst.oiProfile,
    smc: {
      tf3m: inst.smc.tf3mStructure,
      tf15m: inst.smc.tf15mStructure,
      bos: inst.smc.bos,
      choch: inst.smc.choch,
      bslSweep: inst.smc.bslSweep,
      sslSweep: inst.smc.sslSweep,
      deadCatBounceTrap: inst.smc.deadCatBounceTrap,
      upperBsl: inst.smc.upperBsl,
      lowerSsl: inst.smc.lowerSsl,
    },
    coreState: ev.coreState,
    convictionScore: ev.convictionScore,
    whyThisTrade: ev.whyThisTrade,
    invalidations: ev.invalidationConditions,
    guardian: ev.guardianCheck,
    capital: snapshot.capital,
    openPositions: snapshot.positions.map((p) => ({
      symbol: p.symbol,
      entry: p.entryPrice,
      ltp: p.currentPrice,
      unrealizedPnl: p.unrealizedPnl,
      trailingSl: p.trailingSl,
    })),
    topPick: ev.topOptionPicks[0],
  });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Live Desk Telemetry:\n${contextBlock}\n\nTrader Question: ${cleanPrompt}`,
      config: {
        systemInstruction:
          'You are the UltrasonicOS 7-Agent Trading Desk Swarm (Scout, Cartographer, Hunter, Analyst, Guardian, Executioner, Chronicler). Answer concisely in 2-3 crisp institutional trading sentences using exact numbers from the provided live desk telemetry. Never fabricate data outside the snapshot.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = response.text?.trim();
    if (!text) {
      return buildDeterministicSwarmReply(cleanPrompt, snapshot);
    }
    return {
      agent: 'Analyst + Swarm AI',
      answer: text,
      source: 'GEMINI',
    };
  } catch (err) {
    const fallback = buildDeterministicSwarmReply(cleanPrompt, snapshot);
    return {
      ...fallback,
      error: err instanceof Error ? err.message : 'Swarm AI request failed',
    };
  }
}
