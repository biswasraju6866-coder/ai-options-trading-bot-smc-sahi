import React from 'react';
import type {
  AgentEvaluation,
  AgentStatus,
  CoreState,
  InstrumentSnapshot,
  SevenAgentResult,
} from '../types/trading';

interface LivingAiCoreProps {
  instrument: InstrumentSnapshot;
  evaluation: SevenAgentResult;
  selectedAgentId: string | null;
  onSelectAgent: (agent: AgentEvaluation) => void;
}

function getCorePalette(state: CoreState) {
  if (state === 'CE_BUY') {
    return {
      primary: '#10b981',
      secondary: '#38bdf8',
      label: 'CE BUY',
      textClass: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300',
    };
  }
  if (state === 'PE_BUY' || state === 'VETO') {
    return {
      primary: '#f43f5e',
      secondary: '#fb7185',
      label: state === 'VETO' ? 'VETO' : 'PE BUY',
      textClass: 'text-rose-400',
      badgeBg: 'bg-rose-500/15 border-rose-400/40 text-rose-300',
    };
  }
  return {
    primary: '#38bdf8',
    secondary: '#8b5cf6',
    label: 'SCANNING',
    textClass: 'text-sky-400',
    badgeBg: 'bg-sky-500/15 border-sky-400/40 text-sky-300',
  };
}

function getLedColor(status: AgentStatus): string {
  switch (status) {
    case 'ACTIVE':
      return '#10b981';
    case 'NOMINAL':
      return '#38bdf8';
    case 'CAUTION':
      return '#f59e0b';
    case 'VETO':
      return '#f43f5e';
  }
}

export const LivingAiCore: React.FC<LivingAiCoreProps> = ({
  instrument,
  evaluation,
  selectedAgentId,
  onSelectAgent,
}) => {
  const palette = getCorePalette(evaluation.coreState);

  const marketInputs = [
    {
      label: 'Spot vs VWAP',
      value: instrument.spot.toFixed(1),
      sub: `${instrument.spot >= instrument.vwap ? '+' : ''}${(instrument.spot - instrument.vwap).toFixed(1)} · ${instrument.momentum.spotConfirmed ? 'Confirmed' : 'Divergent'}`,
      fillPct: instrument.momentum.spotConfirmed ? 84 : 46,
      barColor: instrument.spot >= instrument.vwap ? '#10b981' : '#f43f5e',
      y: 44,
    },
    {
      label: 'Synth Parity',
      value: instrument.syntheticFuture.toFixed(1),
      sub: `Basis ${instrument.syntheticBasis >= 0 ? '+' : ''}${instrument.syntheticBasis.toFixed(1)} pts`,
      fillPct: instrument.momentum.crossStrikeAgreement,
      barColor: instrument.syntheticBasis >= 0 ? '#38bdf8' : '#f43f5e',
      y: 102,
    },
    {
      label: 'Momentum 15s',
      value: `${instrument.momentum.s15 >= 0 ? '+' : ''}${instrument.momentum.s15.toFixed(2)}%`,
      sub: `5s ${instrument.momentum.s5 >= 0 ? '+' : ''}${instrument.momentum.s5.toFixed(2)}% · 60s ${instrument.momentum.s60 >= 0 ? '+' : ''}${instrument.momentum.s60.toFixed(2)}%`,
      fillPct: Math.min(96, Math.max(20, 50 + instrument.momentum.s15 * 450)),
      barColor: instrument.momentum.s15 >= 0 ? '#10b981' : '#f43f5e',
      y: 160,
    },
    {
      label: 'Order Flow',
      value: `${instrument.orderFlow.cePct}/${instrument.orderFlow.pePct}`,
      sub: instrument.orderFlow.buyWallTrap
        ? 'Buy-Wall Trap!'
        : instrument.orderFlow.absorptionDetected
          ? `Absorption · ${instrument.orderFlow.relativeSpreadRatio.toFixed(2)}x`
          : `Spread ${instrument.orderFlow.relativeSpreadRatio.toFixed(2)}x`,
      fillPct: instrument.orderFlow.cePct,
      barColor: instrument.orderFlow.cePct >= 50 ? '#38bdf8' : '#8b5cf6',
      y: 218,
    },
    {
      label: 'OI & SMC',
      value: `PCR ${instrument.oiProfile.pcr.toFixed(2)}`,
      sub: instrument.smc.deadCatBounceTrap
        ? 'Dead-Cat Trap!'
        : instrument.smc.sslSweep
          ? 'SSL Sweep Reclaim'
          : instrument.smc.bslSweep
            ? 'BSL Sweep Reject'
            : instrument.smc.tf3mStructure,
      fillPct: Math.min(95, Math.max(25, Math.round(instrument.oiProfile.pcr * 55))),
      barColor: instrument.smc.deadCatBounceTrap ? '#f43f5e' : '#8b5cf6',
      y: 276,
    },
  ];

  const agentYs = [30, 73, 116, 159, 202, 245, 288];
  const coreCx = 350;
  const coreCy = 159;

  // Helper to build regular polygon points centered at (0,0)
  const makePolygonPoints = (sides: number, radius: number, rotDeg = -90): string =>
    Array.from({ length: sides }, (_, i) => {
      const rad = ((rotDeg + (360 / sides) * i) * Math.PI) / 180;
      return `${(Math.cos(rad) * radius).toFixed(2)},${(Math.sin(rad) * radius).toFixed(2)}`;
    }).join(' ');

  const hexOuterPts = makePolygonPoints(6, 72, -90);
  const hexInnerPts = makePolygonPoints(6, 56, -90);
  const hexMicroPts = makePolygonPoints(6, 47, -90);
  const hexWireframePts = makePolygonPoints(6, 86, 0);
  const hexVertexCoords = Array.from({ length: 6 }, (_, i) => {
    const rad = (((-90 + 60 * i) * Math.PI) / 180);
    return { x: Math.cos(rad) * 72, y: Math.sin(rad) * 72 };
  });

  // Live conviction arc gauge around hexagonal core (radius 95)
  const convR = 95;
  const convCirc = 2 * Math.PI * convR;
  const convDashOffset = convCirc - (evaluation.convictionPct / 100) * convCirc;

  // Target affordable OTM strike badge inside AI Core
  const topPick = evaluation.topOptionPicks[0];
  const coreStrikeLabel = topPick
    ? `${instrument.id} ${topPick.strike} ${topPick.moneyness}`
    : `${instrument.id} ATM ${instrument.atmStrike}`;

  const confluenceChips = [
    { label: 'SPOT', ok: instrument.momentum.spotConfirmed },
    { label: `PARITY ${instrument.momentum.crossStrikeAgreement}%`, ok: instrument.momentum.crossStrikeAgreement >= 60 },
    { label: `FLOW ${instrument.orderFlow.cePct >= 54 ? 'CE' : instrument.orderFlow.pePct >= 54 ? 'PE' : 'EQ'}`, ok: Math.abs(instrument.orderFlow.cePct - 50) >= 4 },
    { label: instrument.smc.bos ? 'SMC BOS' : 'SMC RNG', ok: instrument.smc.bos || instrument.smc.sslSweep || instrument.smc.bslSweep },
    { label: evaluation.guardianCheck.allowed ? 'AEGIS OK' : 'AEGIS VETO', ok: evaluation.guardianCheck.allowed },
  ];

  return (
    <div className="relative w-full">
      {/* Header Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5 pb-2 border-b border-sky-400/12">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[13px] font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            UltrasonicOS AI Core · Hex-Swarm Matrix
          </h2>
          <span className="text-[11px] font-mono text-slate-400 truncate">
            {instrument.id} · {instrument.exchange} · {instrument.contractType}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[11px]">
          <span className={`px-1.5 py-0.5 rounded border text-[10.5px] font-semibold ${palette.badgeBg}`}>
            {palette.label}
          </span>
          <span className="text-slate-300">
            CONV <strong className="text-slate-100">{evaluation.convictionScore.toFixed(1)}/10</strong>
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-sky-300">
            {instrument.sessionWindow}
          </span>
        </div>
      </div>

      {/* Top Confluence Signal Strip */}
      <div className="px-3 py-1.5 border-b border-sky-400/10 bg-[#050b1a]/80 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          {confluenceChips.map((chip) => (
            <span
              key={chip.label}
              className={`px-1.5 py-0.5 rounded text-[10.5px] font-mono tabular-nums border whitespace-nowrap ${
                chip.ok
                  ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300'
                  : 'bg-slate-900/90 border-slate-700/70 text-slate-400'
              }`}
            >
              {chip.label}
            </span>
          ))}
        </div>
        <span
          className={`text-[10.5px] font-mono whitespace-nowrap shrink-0 ${
            instrument.smc.deadCatBounceTrap
              ? 'text-rose-400'
              : instrument.regime.isConsolidating
                ? 'text-amber-300'
                : 'text-emerald-300'
          }`}
        >
          {instrument.smc.deadCatBounceTrap
            ? 'Dead-Cat Bounce Blocked'
            : instrument.regime.isConsolidating
              ? `Chop Filter Active (ER ${instrument.regime.efficiencyRatio.toFixed(2)}) · Skipping`
              : `${instrument.regime.label} (ER ${instrument.regime.efficiencyRatio.toFixed(2)})`}
        </span>
      </div>

      {/* Cybernetic Hexagonal Quantum Core & 7-Agent Swarm Matrix SVG */}
      <div className="w-full px-1.5 pt-1 pb-0.5">
        <svg
          viewBox="0 0 720 318"
          className="w-full h-auto block select-none"
          role="img"
          aria-label="UltrasonicOS Hexagonal Quantum AI Core connecting 5 live market sensors to 7 autonomous Swarm Agents"
        >
          <defs>
            <radialGradient id="hexAuraGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.46" />
              <stop offset="55%" stopColor={palette.secondary} stopOpacity="0.18" />
              <stop offset="100%" stopColor={palette.primary} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="hexPrismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.42" />
              <stop offset="48%" stopColor="#0a1630" stopOpacity="0.96" />
              <stop offset="100%" stopColor={palette.secondary} stopOpacity="0.34" />
            </linearGradient>
            <linearGradient id="radarWedgeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.42" />
              <stop offset="100%" stopColor={palette.primary} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="busInGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
              <stop offset="100%" stopColor={palette.primary} stopOpacity="0.82" />
            </linearGradient>
            <linearGradient id="busOutGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.82" />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.36" />
            </linearGradient>
            <pattern id="hexGridBg" width="22" height="19" patternUnits="userSpaceOnUse">
              <path
                d="M 5.5 0 L 16.5 0 L 22 9.5 L 16.5 19 L 5.5 19 L 0 9.5 Z"
                fill="none"
                stroke="rgba(56,189,248,0.065)"
                strokeWidth="0.6"
              />
            </pattern>
            <filter id="prismGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle Cybernetic Honeycomb Backdrop inside Central Processor Chamber */}
          <rect
            x="194"
            y="8"
            width="312"
            height="302"
            rx="10"
            fill="url(#hexGridBg)"
            stroke="rgba(56,189,248,0.14)"
            strokeWidth="0.8"
          />

          {/* Tactical HUD Corner Brackets */}
          <g stroke={palette.primary} strokeWidth="1.4" fill="none" opacity="0.65">
            <path d="M 198 22 L 198 12 L 212 12" />
            <path d="M 488 12 L 502 12 L 502 22" />
            <path d="M 198 296 L 198 306 L 212 306" />
            <path d="M 488 306 L 502 306 L 502 296" />
          </g>

          {/* 4 Corner Telemetry HUD Pods */}
          <g transform="translate(204, 16)">
            <polygon points="0,6 6,0 92,0 92,28 86,34 0,34" fill="#071022" stroke="rgba(56,189,248,0.26)" strokeWidth="0.9" />
            <text x="8" y="13" fill="#94a3b8" fontSize="9" fontFamily="Plus Jakarta Sans, sans-serif">5s Impulse</text>
            <text
              x="8"
              y="27"
              fill={instrument.momentum.s5 >= 0 ? '#10b981' : '#f43f5e'}
              fontSize="11"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {instrument.momentum.s5 >= 0 ? '+' : ''}{instrument.momentum.s5.toFixed(2)}%
            </text>
          </g>

          <g transform="translate(404, 16)">
            <polygon points="0,0 86,0 92,6 92,34 6,34 0,28" fill="#071022" stroke="rgba(139,92,246,0.28)" strokeWidth="0.9" />
            <text x="8" y="13" fill="#94a3b8" fontSize="9" fontFamily="Plus Jakarta Sans, sans-serif">60s Trend</text>
            <text
              x="8"
              y="27"
              fill={instrument.momentum.s60 >= 0 ? '#38bdf8' : '#f43f5e'}
              fontSize="11"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {instrument.momentum.s60 >= 0 ? '+' : ''}{instrument.momentum.s60.toFixed(2)}%
            </text>
          </g>

          <g transform="translate(204, 268)">
            <polygon points="0,0 122,0 128,6 128,34 6,34 0,28" fill="#071022" stroke="rgba(56,189,248,0.26)" strokeWidth="0.9" />
            <text x="8" y="13" fill="#94a3b8" fontSize="9" fontFamily="Plus Jakarta Sans, sans-serif">OI Regime</text>
            <text
              x="8"
              y="27"
              fill="#38bdf8"
              fontSize="9.8"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {instrument.oiProfile.oiTrend.replace('_', ' ')}
            </text>
          </g>

          <g transform="translate(368, 268)">
            <polygon points="6,0 128,0 128,28 122,34 0,34 0,6" fill="#071022" stroke="rgba(139,92,246,0.28)" strokeWidth="0.9" />
            <text x="8" y="13" fill="#94a3b8" fontSize="9" fontFamily="Plus Jakarta Sans, sans-serif">15m HTF SMC</text>
            <text
              x="8"
              y="27"
              fill="#c4b5fd"
              fontSize="9.8"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {instrument.smc.tf15mStructure}
            </text>
          </g>

          {/* 45°-Chamfered PCB Neural Bus Traces (Left Inputs -> Hex Core) */}
          {marketInputs.map((inp, idx) => {
            const kneeX = 218 + (idx === 2 ? 18 : idx === 1 || idx === 3 ? 10 : 2);
            const pathD = `M 184 ${inp.y} L ${kneeX} ${inp.y} L ${coreCx - 86} ${coreCy}`;
            return (
              <g key={inp.label}>
                <path d={pathD} fill="none" stroke="url(#busInGrad)" strokeWidth="1.25" />
                <circle cx={kneeX} cy={inp.y} r="2.2" fill="#0c1830" stroke={palette.primary} strokeWidth="1" />
                <path
                  d={pathD}
                  fill="none"
                  stroke={palette.primary}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className="animate-packet-in"
                  style={{ animationDelay: `${idx * -0.29}s` }}
                  filter="url(#prismGlow)"
                />
              </g>
            );
          })}

          {/* 45°-Chamfered PCB Neural Bus Traces (Hex Core -> 7 Swarm Agents) */}
          {evaluation.agents.map((agent, idx) => {
            const ay = agentYs[idx] ?? 159;
            const kneeX = 480 - (idx === 3 ? 18 : idx === 2 || idx === 4 ? 10 : 2);
            const pathD = `M ${coreCx + 86} ${coreCy} L ${kneeX} ${ay} L 514 ${ay}`;
            const ledColor = getLedColor(agent.status);
            return (
              <g key={agent.id}>
                <path d={pathD} fill="none" stroke="url(#busOutGrad)" strokeWidth="1.2" />
                <circle cx={kneeX} cy={ay} r="2.1" fill="#0c1830" stroke={ledColor} strokeWidth="1" />
                <path
                  d={pathD}
                  fill="none"
                  stroke={ledColor}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  className="animate-packet-out"
                  style={{ animationDelay: `${idx * -0.22}s` }}
                  filter="url(#prismGlow)"
                />
              </g>
            );
          })}

          {/* Left 5 Live Market Sensor Modules (Chamfered Cybernetic Cards) */}
          {marketInputs.map((inp) => (
            <g key={`node-${inp.label}`} transform={`translate(6, ${inp.y - 24})`}>
              <polygon
                points="0,0 171,0 178,7 178,41 171,48 0,48"
                fill="#081226"
                stroke="rgba(56,189,248,0.24)"
                strokeWidth="1"
              />
              <rect x="0" y="6" width="2.5" height="36" rx="1" fill={inp.barColor} opacity="0.9" />
              <circle cx="178" cy="24" r="3" fill={palette.primary} />
              <text
                x="10"
                y="15"
                fill="#94a3b8"
                fontSize="10"
                fontWeight="500"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {inp.label}
              </text>
              <text
                x="167"
                y="15"
                textAnchor="end"
                fill="#f1f5f9"
                fontSize="11"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {inp.value}
              </text>
              <text
                x="10"
                y="29"
                fill="#38bdf8"
                fontSize="9.2"
                fontFamily="JetBrains Mono, monospace"
              >
                {inp.sub}
              </text>
              <rect x="10" y="36" width="157" height="4" rx="1.5" fill="#0f1b36" />
              <rect
                x="10"
                y="36"
                width={Math.max(12, Math.round((inp.fillPct / 100) * 157))}
                height="4"
                rx="1.5"
                fill={inp.barColor}
                opacity="0.9"
              />
            </g>
          ))}

          {/* CENTRAL HEXAGONAL HOLOGRAPHIC QUANTUM AI CORE */}
          <g transform={`translate(${coreCx}, ${coreCy})`}>
            {/* Breathing Deep-Space Aura */}
            <circle cx="0" cy="0" r="108" fill="url(#hexAuraGrad)" className="animate-aura-breath" />

            {/* Live Conviction Progress Ring (Outer Halo) */}
            <circle
              cx="0"
              cy="0"
              r={convR}
              fill="none"
              stroke="rgba(148,163,184,0.14)"
              strokeWidth="2.5"
            />
            <circle
              cx="0"
              cy="0"
              r={convR}
              fill="none"
              stroke={palette.primary}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeDasharray={convCirc}
              strokeDashoffset={convDashOffset}
              transform="rotate(-90)"
              opacity="0.88"
              filter="url(#prismGlow)"
            />

            {/* Slow Counter-Rotating Outer Wireframe Hexagon Shield */}
            <g className="animate-orbit-slow-ccw">
              <polygon
                points={hexWireframePts}
                fill="none"
                stroke={palette.secondary}
                strokeWidth="1.2"
                strokeDasharray="14 6 3 6"
                opacity="0.72"
              />
              {/* 3 Segmented Holographic Arc Blades */}
              {[0, 120, 240].map((rot) => (
                <path
                  key={rot}
                  d="M -26 -80 A 84 84 0 0 1 26 -80"
                  fill="none"
                  stroke={palette.primary}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  transform={`rotate(${rot})`}
                  opacity="0.78"
                />
              ))}
            </g>

            {/* Active Sweeping Quantum Radar Wedge */}
            <g className="animate-radar-sweep">
              <path
                d="M 0 0 L 0 -82 A 82 82 0 0 1 58 -58 Z"
                fill="url(#radarWedgeGrad)"
                opacity="0.55"
              />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="-82"
                stroke={palette.primary}
                strokeWidth="1.3"
                opacity="0.85"
              />
              <circle cx="0" cy="-82" r="3.2" fill={palette.primary} filter="url(#prismGlow)" />
            </g>

            {/* Static Structural Hexagonal Lattice + Glowing Vertex Nodes */}
            <polygon
              points={hexOuterPts}
              fill="rgba(6, 12, 27, 0.72)"
              stroke={palette.primary}
              strokeWidth="1.4"
              opacity="0.82"
            />
            {hexVertexCoords.map((pt, idx) => (
              <g key={idx}>
                <line
                  x1="0"
                  y1="0"
                  x2={pt.x}
                  y2={pt.y}
                  stroke={palette.secondary}
                  strokeWidth="0.6"
                  opacity="0.24"
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="3"
                  fill="#040814"
                  stroke={idx % 2 === 0 ? palette.primary : palette.secondary}
                  strokeWidth="1.5"
                />
              </g>
            ))}

            {/* Heartbeat Pulsing Inner Hexagonal Quantum Core Prism */}
            <g className="animate-core-pulse">
              <polygon
                points={hexInnerPts}
                fill="url(#hexPrismGrad)"
                stroke={palette.primary}
                strokeWidth="2"
                filter="url(#prismGlow)"
              />
              <polygon
                points={hexMicroPts}
                fill="none"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="0.9"
                strokeDasharray="6 3"
              />

              {/* Central Core Status Readout */}
              <text
                x="0"
                y="-19"
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="8.6"
                fontWeight="700"
                letterSpacing="1.6"
                fontFamily="JetBrains Mono, monospace"
              >
                SWARM CORE
              </text>
              <text
                x="0"
                y="2"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="13.5"
                fontWeight="800"
                letterSpacing="0.4"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {palette.label}
              </text>
              <text
                x="0"
                y="19"
                textAnchor="middle"
                fill={palette.primary}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {evaluation.convictionPct}% · {evaluation.convictionScore.toFixed(1)}/10
              </text>
              <text
                x="0"
                y="32"
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="8.2"
                fontFamily="JetBrains Mono, monospace"
              >
                {coreStrikeLabel.slice(0, 21)}
              </text>
            </g>
          </g>

          {/* Right 7 Tactical Swarm Agent Modules (Hex Badge + Segmented LED Bars) */}
          {evaluation.agents.map((agent, idx) => {
            const ay = agentYs[idx] ?? 159;
            const ledColor = getLedColor(agent.status);
            const isSelected = selectedAgentId === agent.id;
            const activeSegments = Math.max(1, Math.min(10, Math.round(agent.confidencePct / 10)));

            return (
              <g
                key={agent.id}
                transform={`translate(514, ${ay - 18})`}
                onClick={() => onSelectAgent(agent)}
                style={{ cursor: 'pointer' }}
              >
                {/* Chamfered Tactical Agent Plate */}
                <polygon
                  points="7,0 200,0 200,29 193,36 0,36 0,7"
                  fill={isSelected ? '#122246' : '#081226'}
                  stroke={isSelected ? ledColor : 'rgba(56,189,248,0.24)'}
                  strokeWidth={isSelected ? '1.5' : '1'}
                />
                {/* Left Input Connector Pin */}
                <circle cx="0" cy="18" r="2.8" fill={ledColor} />

                {/* Mini Hexagonal Agent Node Badge (01..07) */}
                <g transform="translate(17, 18)">
                  <polygon
                    points="0,-10 8.6,-5 8.6,5 0,10 -8.6,5 -8.6,-5"
                    fill="#040814"
                    stroke={ledColor}
                    strokeWidth="1.2"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="3.2"
                    fill={ledColor}
                    className="animate-led"
                    filter="url(#prismGlow)"
                  />
                </g>

                {/* Agent Name, Live Metric & Confidence % */}
                <text
                  x="31"
                  y="14"
                  fill="#f8fafc"
                  fontSize="10.8"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {agent.name}
                </text>
                <text
                  x="104"
                  y="14"
                  fill="#94a3b8"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {agent.metricValue}
                </text>
                <text
                  x="192"
                  y="14.5"
                  textAnchor="end"
                  fill={ledColor}
                  fontSize="11.2"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {agent.confidencePct}%
                </text>

                {/* 10-Segment Cybernetic LED Confidence Meter */}
                {Array.from({ length: 10 }, (_, segIdx) => (
                  <rect
                    key={segIdx}
                    x={31 + segIdx * 16.2}
                    y="22.5"
                    width="13.5"
                    height="4.5"
                    rx="1"
                    fill={segIdx < activeSegments ? ledColor : '#0f1b36'}
                    opacity={segIdx < activeSegments ? 0.92 : 0.75}
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live 5-Strike Put-Call Parity Matrix Strip (Fills Core Lower Zone with Institutional Options Data) */}
      <div className="px-3 pb-2 pt-1 border-t border-sky-400/10">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11.5px] font-semibold text-slate-200">
            Put-Call Parity Synthetic Matrix (ATM ±2 Strikes)
          </span>
          <span className="text-[11px] font-mono tabular-nums text-sky-300">
            Weighted F_syn {instrument.syntheticFuture.toFixed(1)} · Sync {instrument.momentum.crossStrikeAgreement}%
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 font-mono tabular-nums">
          {instrument.strikes.map((sq) => {
            const isAtm = sq.strike === instrument.atmStrike;
            const posBasis = sq.basis >= 0;
            return (
              <div
                key={sq.strike}
                className={`rounded px-2 py-1 border ${
                  isAtm
                    ? 'bg-sky-500/14 border-sky-400/45'
                    : 'bg-[#060c1b] border-sky-400/12'
                }`}
              >
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className={isAtm ? 'font-bold text-sky-200' : 'text-slate-300'}>
                    {sq.strike}
                  </span>
                  <span className={posBasis ? 'text-emerald-400' : 'text-rose-400'}>
                    {posBasis ? '+' : ''}{sq.basis.toFixed(1)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>C {sq.ceLtp.toFixed(0)}</span>
                  <span>P {sq.peLtp.toFixed(0)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
