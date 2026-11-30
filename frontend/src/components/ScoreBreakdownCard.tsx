import type { AssetDetailResponse, SqueezeScoreBreakdown } from "../types/market";
import { formatPct, formatPrice, formatUsd, regimeBadge } from "../utils/format";

interface ScoreBreakdownCardProps {
  detail: AssetDetailResponse;
}

const FACTORS: Array<{ key: keyof SqueezeScoreBreakdown; label: string; max: number }> = [
  { key: "funding_crowding", label: "Funding Crowding", max: 26 },
  { key: "oi_buildup_pressure", label: "OI Buildup Pressure", max: 22 },
  { key: "taker_cvd_absorption", label: "Taker / CVD Flow", max: 18 },
  { key: "cluster_proximity_fuel", label: "Cluster Proximity", max: 16 },
  { key: "orderbook_vacuum", label: "Orderbook Vacuum", max: 10 },
  { key: "cross_venue_divergence", label: "Venue & Whale Div", max: 8 },
];

export function ScoreBreakdownCard({ detail }: ScoreBreakdownCardProps) {
  const f = detail.features;
  const badge = regimeBadge(f.regime);
  const isShortDom = detail.short_squeeze_score >= detail.long_squeeze_score;
  const activeBreakdown = isShortDom ? detail.breakdown_short : detail.breakdown_long;

  return (
    <div className="bg-[#0b0f17] border border-slate-800/80 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-white tracking-tight">
              {detail.base} <span className="text-slate-500 font-normal text-sm">PERPETUAL</span>
            </h1>
            <span className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${badge.cls}`}>
              {badge.label}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-mono-num">
            <span className="text-lg font-bold text-slate-100">{formatPrice(f.price)}</span>
            <span className={f.price_change_24h_pct >= 0 ? "text-emerald-400" : "text-rose-400"}>
              24h {formatPct(f.price_change_24h_pct)}
            </span>
            <span className="text-slate-400">
              OI {formatUsd(f.oi_total_usd)} (4h{" "}
              <span className={f.oi_change_4h_pct >= 0 ? "text-sky-300" : "text-amber-300"}>
                {formatPct(f.oi_change_4h_pct)}
              </span>
              )
            </span>
            <span className={f.weighted_funding_8h_pct < 0 ? "text-emerald-400" : "text-amber-300"}>
              8h Fund: {f.weighted_funding_8h_pct >= 0 ? "+" : ""}
              {f.weighted_funding_8h_pct.toFixed(4)}% (Z={f.funding_zscore.toFixed(2)})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/35 text-center min-w-[115px]">
            <div className="text-[10px] uppercase tracking-wider text-emerald-300/90 font-semibold">
              Short Squeeze
            </div>
            <div className="text-2xl font-bold font-mono-num text-emerald-300">
              {detail.short_squeeze_score.toFixed(1)}
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-rose-500/10 border border-rose-500/35 text-center min-w-[115px]">
            <div className="text-[10px] uppercase tracking-wider text-rose-300/90 font-semibold">
              Long Flush
            </div>
            <div className="text-2xl font-bold font-mono-num text-rose-300">
              {detail.long_squeeze_score.toFixed(1)}
            </div>
          </div>
        </div>
      </div>

      {/* Transparent 6-Factor Attribution Bars */}
      <div className="pt-2 border-t border-slate-800/80">
        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-2">
          <span className="uppercase tracking-wider font-semibold">
            {isShortDom ? "Short Squeeze" : "Long Flush"} Factor Attribution (Transparent Quant Model)
          </span>
          <span className="font-mono-num">
            Taker B/S: {f.taker_buy_sell_ratio_1h.toFixed(2)}x · Top Trader L/S: {f.top_trader_ls_ratio.toFixed(2)} vs Retail {f.global_ls_ratio.toFixed(2)}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {FACTORS.map((fac) => {
            const val = activeBreakdown[fac.key];
            const pct = Math.min(100, (val / fac.max) * 100);
            return (
              <div key={fac.key} className="bg-slate-900/70 border border-slate-800/70 rounded-lg p-2">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span className="truncate">{fac.label}</span>
                  <span className="font-mono-num text-slate-200 font-semibold">
                    {val.toFixed(1)}/{fac.max}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isShortDom ? "bg-emerald-400" : "bg-rose-400"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
