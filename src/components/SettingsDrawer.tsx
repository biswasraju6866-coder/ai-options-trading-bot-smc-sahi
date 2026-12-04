import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import type { DeskSnapshot } from '../types/trading';

interface SettingsDrawerProps {
  snapshot: DeskSnapshot;
  open: boolean;
  onClose: () => void;
  onSave: (payload: {
    sahi?: {
      baseUrl: string;
      apiKey: string;
      accessToken: string;
      accountLabel: string;
    };
    strategy: DeskSnapshot['strategy'];
    risk: DeskSnapshot['risk'];
  }) => Promise<void>;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  snapshot,
  open,
  onClose,
  onSave,
}) => {
  const [baseUrl, setBaseUrl] = useState(snapshot.sahi.baseUrl);
  const [apiKey, setApiKey] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [accountLabel, setAccountLabel] = useState(snapshot.sahi.accountLabel);

  const [strategy, setStrategy] = useState(snapshot.strategy);
  const [risk, setRisk] = useState(snapshot.risk);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStrategy(snapshot.strategy);
      setRisk(snapshot.risk);
    }
  }, [open, snapshot.strategy, snapshot.risk]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Parameters<SettingsDrawerProps['onSave']>[0] = {
        strategy,
        risk,
      };
      if (apiKey.trim() || accessToken.trim() || baseUrl !== snapshot.sahi.baseUrl) {
        payload.sahi = { baseUrl, apiKey, accessToken, accountLabel };
      }
      await onSave(payload);
      setApiKey('');
      setAccessToken('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bento-cell p-3 mb-2 border-sky-400/30">
      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-sky-400/12">
        <div>
          <h3 className="text-[13px] font-semibold text-slate-100">
            Desk Settings — Sahi Broker Auth, Strategy & AEGIS Risk
          </h3>
          <p className="text-[11px] text-slate-400">
            Sahi tokens are held strictly in server memory; Strategy & AEGIS settings persist to SQLite.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-100 rounded cursor-pointer"
          aria-label="Close Settings"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-[11.5px]">
        {/* Sahi Auth */}
        <div className="bg-[#060c1b] border border-sky-400/12 rounded-md p-2.5 space-y-2">
          <div className="text-[12px] font-semibold text-sky-300">Sahi Broker API</div>
          <label className="block">
            <span className="text-slate-400 text-[11px]">REST Base URL (HTTPS)</span>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
            />
          </label>
          <label className="block">
            <span className="text-slate-400 text-[11px]">Sahi API Key (server-side)</span>
            <input
              type="password"
              placeholder={snapshot.sahi.authenticated ? 'Configured on server' : 'Optional Sahi API Key'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
            />
          </label>
          <label className="block">
            <span className="text-slate-400 text-[11px]">Sahi Access Token</span>
            <input
              type="password"
              placeholder={snapshot.sahi.authenticated ? 'Session armed' : 'Optional Sahi Access Token'}
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
            />
          </label>
          <label className="block">
            <span className="text-slate-400 text-[11px]">Desk Account Label</span>
            <input
              type="text"
              value={accountLabel}
              onChange={(e) => setAccountLabel(e.target.value)}
              className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 text-[11px]"
            />
          </label>
        </div>

        {/* Strategy */}
        <div className="bg-[#060c1b] border border-sky-400/12 rounded-md p-2.5 space-y-2">
          <div className="text-[12px] font-semibold text-violet-300">Strategy & Executioner</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-slate-400 text-[11px]">Execution Mode</span>
              <select
                value={strategy.executionMode}
                onChange={(e) =>
                  setStrategy({
                    ...strategy,
                    executionMode: e.target.value === 'LIVE' ? 'LIVE' : 'PAPER',
                  })
                }
                className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
              >
                <option value="PAPER">PAPER</option>
                <option value="LIVE">LIVE (Sahi)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-slate-400 text-[11px]">Min Conviction</span>
              <input
                type="number"
                step="0.1"
                min="4"
                max="9.5"
                value={strategy.minConvictionScore}
                onChange={(e) =>
                  setStrategy({ ...strategy, minConvictionScore: Number(e.target.value) })
                }
                className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 text-[11px]">Fixed SL %</span>
              <input
                type="number"
                value={strategy.fixedSlPct}
                onChange={(e) => setStrategy({ ...strategy, fixedSlPct: Number(e.target.value) })}
                className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 text-[11px]">Trailing SL %</span>
              <input
                type="number"
                value={strategy.trailingSlPct}
                onChange={(e) =>
                  setStrategy({ ...strategy, trailingSlPct: Number(e.target.value) })
                }
                className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 text-[11px]">Wick Delay (s)</span>
              <input
                type="number"
                value={strategy.wickProtectionSec}
                onChange={(e) =>
                  setStrategy({ ...strategy, wickProtectionSec: Number(e.target.value) })
                }
                className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 text-[11px]">3m Scalp Hold (s)</span>
              <input
                type="number"
                value={strategy.minScalpHoldSec}
                onChange={(e) =>
                  setStrategy({ ...strategy, minScalpHoldSec: Number(e.target.value) })
                }
                className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
              />
            </label>
          </div>
          <div className="flex items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={strategy.autoExecute}
                onChange={(e) => setStrategy({ ...strategy, autoExecute: e.target.checked })}
              />
              Auto-Execute
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={strategy.blockDeadCatBounce}
                onChange={(e) =>
                  setStrategy({ ...strategy, blockDeadCatBounce: e.target.checked })
                }
              />
              Block Dead-Cat Traps
            </label>
          </div>
        </div>

        {/* AEGIS Risk */}
        <div className="bg-[#060c1b] border border-sky-400/12 rounded-md p-2.5 flex flex-col justify-between space-y-2">
          <div className="space-y-2">
            <div className="text-[12px] font-semibold text-emerald-300">AEGIS Risk Guardian</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block col-span-2">
                <span className="text-slate-400 text-[11px]">Trading Capital (₹ · Auto-OTM Budget)</span>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  value={risk.startingCapital}
                  onChange={(e) =>
                    setRisk({ ...risk, startingCapital: Number(e.target.value) })
                  }
                  className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 text-[11px]">Daily Loss Cap (₹)</span>
                <input
                  type="number"
                  value={risk.dailyLossLimitInr}
                  onChange={(e) =>
                    setRisk({ ...risk, dailyLossLimitInr: Number(e.target.value) })
                  }
                  className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 text-[11px]">Max Trades / Day</span>
                <input
                  type="number"
                  value={risk.maxTradesPerDay}
                  onChange={(e) => setRisk({ ...risk, maxTradesPerDay: Number(e.target.value) })}
                  className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 text-[11px]">Max Loss Streak</span>
                <input
                  type="number"
                  value={risk.maxConsecutiveLosses}
                  onChange={(e) =>
                    setRisk({ ...risk, maxConsecutiveLosses: Number(e.target.value) })
                  }
                  className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 text-[11px]">Cooldown (s)</span>
                <input
                  type="number"
                  value={risk.cooldownAfterLossSec}
                  onChange={(e) =>
                    setRisk({ ...risk, cooldownAfterLossSec: Number(e.target.value) })
                  }
                  className="mt-0.5 w-full bg-[#040814] border border-sky-400/20 rounded px-2 py-1 text-slate-100 font-mono text-[11px]"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[11.5px] text-slate-300 hover:text-white rounded border border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Apply & Persist'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
