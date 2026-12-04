import React from 'react';
import { X } from 'lucide-react';
import type { BacktestVariant, InstrumentId } from '../types/trading';

interface BacktestModalProps {
  open: boolean;
  instrumentId: InstrumentId;
  variants: BacktestVariant[];
  loading: boolean;
  onChangeInstrument: (id: InstrumentId) => void;
  onClose: () => void;
}

const INSTRUMENTS: InstrumentId[] = ['NIFTY', 'BANKNIFTY', 'SENSEX', 'GOLD', 'SILVER'];

export const BacktestModal: React.FC<BacktestModalProps> = ({
  open,
  instrumentId,
  variants,
  loading,
  onChangeInstrument,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chronicler A/B/C/D Backtester"
    >
      <div className="bento-cell w-full max-w-3xl p-4 border-violet-400/35">
        <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-sky-400/15">
          <div>
            <h3 className="text-[14px] font-semibold text-slate-100">
              Chronicler A/B/C/D Confluence Backtester
            </h3>
            <p className="text-[11.5px] text-slate-400">
              Compares rigid blocking gates against Human Confluence, Synthetic Parity, and full 7-Agent AEGIS execution.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 mb-3">
          {INSTRUMENTS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeInstrument(id)}
              className={`px-2.5 py-1 text-[11.5px] font-mono rounded border transition-colors cursor-pointer ${
                id === instrumentId
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 font-semibold'
                  : 'bg-[#060c1b] border-sky-400/15 text-slate-400 hover:text-slate-200'
              }`}
            >
              {id}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-8 text-center text-[12px] text-slate-400 font-mono">
            Evaluating A/B/C/D profiles on {instrumentId}...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11.5px]">
              <thead>
                <tr className="border-b border-sky-400/15 text-slate-400 font-mono text-[11px]">
                  <th className="py-2 pr-2">Profile</th>
                  <th className="py-2 px-2 text-right">Trades</th>
                  <th className="py-2 px-2 text-right">Win %</th>
                  <th className="py-2 px-2 text-right">Net P&L</th>
                  <th className="py-2 px-2 text-right">PF</th>
                  <th className="py-2 px-2 text-right">Max DD</th>
                  <th className="py-2 pl-2 text-right">Sharpe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/10 font-mono tabular-nums">
                {variants.map((v) => {
                  const highlight = v.code === 'D';
                  return (
                    <tr
                      key={v.code}
                      className={highlight ? 'bg-emerald-500/10' : ''}
                    >
                      <td className="py-2 pr-2 font-sans">
                        <div className="font-semibold text-slate-100">{v.name}</div>
                        <div className="text-[10.5px] text-slate-400">{v.description}</div>
                      </td>
                      <td className="py-2 px-2 text-right text-slate-200">{v.trades}</td>
                      <td className="py-2 px-2 text-right text-sky-300">
                        {v.winRatePct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-2 text-right font-semibold text-emerald-400">
                        +₹{v.netPnlInr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-200">
                        {v.profitFactor.toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-right text-rose-300">
                        {v.maxDrawdownPct.toFixed(1)}%
                      </td>
                      <td className="py-2 pl-2 text-right font-semibold text-violet-300">
                        {v.sharpe.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
