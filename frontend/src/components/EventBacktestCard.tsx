import { FlaskConical } from "lucide-react";
import type { EventBacktestResult } from "../types/market";
import { formatPct, formatPrice } from "../utils/format";

interface EventBacktestCardProps {
  backtest: EventBacktestResult | null;
  loading: boolean;
  direction: "SHORT_SQUEEZE" | "LONG_SQUEEZE";
  threshold: number;
  onDirectionChange: (d: "SHORT_SQUEEZE" | "LONG_SQUEEZE") => void;
  onThresholdChange: (t: number) => void;
}

export function EventBacktestCard({
  backtest,
  loading,
  direction,
  threshold,
  onDirectionChange,
  onThresholdChange,
}: EventBacktestCardProps) {
  return (
    <div className="bg-[#0b0f17] border border-slate-800/80 rounded-xl p-3.5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-cyan-400" />
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Causal 21-Day Event-Study Backtester
            </h3>
            <p className="text-[10px] text-slate-500">
              Live historical validation on actual 1h OI, Funding &amp; Taker CVD
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <div className="flex bg-slate-900 border border-slate-800 rounded-md p-0.5">
            {(["SHORT_SQUEEZE", "LONG_SQUEEZE"] as const).map((d) => (
              <button
                key={d}
                onClick={() => onDirectionChange(d)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition ${
                  direction === d
                    ? d === "SHORT_SQUEEZE"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {d === "SHORT_SQUEEZE" ? "Short Sq" : "Long Flush"}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono-num">
            <span>Thr ≥ {threshold}</span>
            <input
              type="range"
              min={30}
              max={65}
              step={5}
              value={threshold}
              onChange={(e) => onThresholdChange(Number(e.target.value))}
              className="w-20 accent-cyan-400 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {loading || !backtest ? (
        <div className="py-8 text-center text-xs text-slate-500">
          Running causal historical event study...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono-num">
            <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-2">
              <div className="text-[10px] text-slate-500">Signals (21d)</div>
              <div className="text-sm font-bold text-white">{backtest.total_signals}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-2">
              <div className="text-[10px] text-slate-500">12h Hit Rate</div>
              <div className="text-sm font-bold text-cyan-300">{backtest.hit_rate_12h_pct}%</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-2">
              <div className="text-[10px] text-slate-500">Edge vs Random</div>
              <div
                className={`text-sm font-bold ${
                  backtest.edge_over_baseline_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {formatPct(backtest.edge_over_baseline_pct, 1)}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-2">
              <div className="text-[10px] text-slate-500">Avg 12h MFE / MAE</div>
              <div className="text-xs font-bold">
                <span className="text-emerald-400">+{backtest.avg_mfe_12h_pct}%</span>
                <span className="text-slate-600"> / </span>
                <span className="text-rose-400">{backtest.avg_mae_12h_pct}%</span>
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-2">
              <div className="text-[10px] text-slate-500">Profit Factor</div>
              <div className="text-sm font-bold text-amber-300">{backtest.profit_factor.toFixed(2)}</div>
            </div>
          </div>

          {backtest.samples.length > 0 && (
            <div className="max-h-36 overflow-y-auto border border-slate-800/70 rounded-lg">
              <table className="w-full text-left text-[10px] font-mono-num">
                <thead className="bg-slate-900/90 text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-2.5 py-1.5">Timestamp</th>
                    <th className="px-2 py-1.5 text-right">Score</th>
                    <th className="px-2 py-1.5 text-right">Entry</th>
                    <th className="px-2 py-1.5 text-right">4h Ret</th>
                    <th className="px-2 py-1.5 text-right">12h Ret</th>
                    <th className="px-2.5 py-1.5 text-right">MFE 12h</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {backtest.samples.slice(0, 8).map((s, idx) => (
                    <tr key={idx} className="hover:bg-slate-900/50">
                      <td className="px-2.5 py-1 text-slate-400">
                        {new Date(s.timestamp * 1000).toLocaleString([], {
                          month: "short",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-2 py-1 text-right text-slate-200">{s.squeeze_score.toFixed(0)}</td>
                      <td className="px-2 py-1 text-right text-slate-300">{formatPrice(s.entry_price)}</td>
                      <td
                        className={`px-2 py-1 text-right ${
                          s.return_4h_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {formatPct(s.return_4h_pct)}
                      </td>
                      <td
                        className={`px-2 py-1 text-right font-semibold ${
                          s.return_12h_pct >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {formatPct(s.return_12h_pct)}
                      </td>
                      <td className="px-2.5 py-1 text-right text-cyan-300">
                        +{s.max_favorable_12h_pct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
