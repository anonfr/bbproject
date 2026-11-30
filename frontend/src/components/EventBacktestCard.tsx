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
    <div className="framer-card rounded-2xl p-5 flex flex-col gap-4 h-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
            <FlaskConical className="w-4 h-4 text-zinc-300" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-white">Causal 21-Day Event Study</h3>
            <p className="text-[11px] text-zinc-500">
              No-lookahead validation on 1h OI, Funding &amp; Taker CVD
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-[11px]">
          <div className="flex p-0.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
            {(["SHORT_SQUEEZE", "LONG_SQUEEZE"] as const).map((d) => (
              <button
                key={d}
                onClick={() => onDirectionChange(d)}
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium cursor-pointer transition ${
                  direction === d
                    ? d === "SHORT_SQUEEZE"
                      ? "bg-[#00E599]/15 text-[#00E599]"
                      : "bg-[#FF4D6D]/15 text-[#FF4D6D]"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                {d === "SHORT_SQUEEZE" ? "Short Sq" : "Long Flush"}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-mono-num">
            <span>Thr ≥ {threshold}</span>
            <input
              type="range"
              min={30}
              max={65}
              step={5}
              value={threshold}
              onChange={(e) => onThresholdChange(Number(e.target.value))}
              className="w-16 accent-[#00E599] cursor-pointer"
            />
          </label>
        </div>
      </div>

      {loading || !backtest ? (
        <div className="py-12 text-center text-xs text-zinc-500">
          Running causal historical event study...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono-num">
            <div className="framer-well rounded-xl p-2.5">
              <div className="text-[10px] text-zinc-500">Signals</div>
              <div className="text-base font-bold text-white mt-0.5">{backtest.total_signals}</div>
            </div>
            <div className="framer-well rounded-xl p-2.5">
              <div className="text-[10px] text-zinc-500">12h Win Rate</div>
              <div className="text-base font-bold text-white mt-0.5">{backtest.hit_rate_12h_pct}%</div>
            </div>
            <div className="framer-well rounded-xl p-2.5">
              <div className="text-[10px] text-zinc-500">Edge vs Base</div>
              <div
                className={`text-base font-bold mt-0.5 ${
                  backtest.edge_over_baseline_pct >= 0 ? "text-[#00E599]" : "text-[#FF4D6D]"
                }`}
              >
                {formatPct(backtest.edge_over_baseline_pct, 1)}
              </div>
            </div>
            <div className="framer-well rounded-xl p-2.5">
              <div className="text-[10px] text-zinc-500">MFE / MAE</div>
              <div className="text-xs font-semibold mt-1">
                <span className="text-[#00E599]">+{backtest.avg_mfe_12h_pct}%</span>
                <span className="text-zinc-600"> / </span>
                <span className="text-[#FF4D6D]">{backtest.avg_mae_12h_pct}%</span>
              </div>
            </div>
            <div className="framer-well rounded-xl p-2.5">
              <div className="text-[10px] text-zinc-500">Profit Factor</div>
              <div className="text-base font-bold text-zinc-100 mt-0.5">
                {backtest.profit_factor.toFixed(2)}
              </div>
            </div>
          </div>

          {backtest.samples.length > 0 ? (
            <div className="max-h-52 overflow-y-auto framer-well rounded-xl">
              <table className="w-full text-left text-[11px] font-mono-num">
                <thead className="bg-[#0e1016] text-zinc-500 sticky top-0 border-b border-white/[0.06]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Time</th>
                    <th className="px-2 py-2 font-medium text-right">Score</th>
                    <th className="px-2 py-2 font-medium text-right">Entry</th>
                    <th className="px-2 py-2 font-medium text-right">4h</th>
                    <th className="px-2 py-2 font-medium text-right">12h</th>
                    <th className="px-3 py-2 font-medium text-right">MFE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {backtest.samples.slice(0, 10).map((s, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.03]">
                      <td className="px-3 py-1.5 text-zinc-400">
                        {new Date(s.timestamp * 1000).toLocaleString([], {
                          month: "short",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-2 py-1.5 text-right text-zinc-200">{s.squeeze_score.toFixed(0)}</td>
                      <td className="px-2 py-1.5 text-right text-zinc-300">{formatPrice(s.entry_price)}</td>
                      <td
                        className={`px-2 py-1.5 text-right ${
                          s.return_4h_pct >= 0 ? "text-[#00E599]" : "text-[#FF4D6D]"
                        }`}
                      >
                        {formatPct(s.return_4h_pct)}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right font-semibold ${
                          s.return_12h_pct >= 0 ? "text-[#00E599]" : "text-[#FF4D6D]"
                        }`}
                      >
                        {formatPct(s.return_12h_pct)}
                      </td>
                      <td className="px-3 py-1.5 text-right text-zinc-300">
                        +{s.max_favorable_12h_pct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="framer-well rounded-xl p-6 text-center text-xs text-zinc-500">
              No triggers crossed threshold {threshold} in the last 21 days — lower slider to inspect more samples.
            </div>
          )}
        </>
      )}
    </div>
  );
}
