import type { AssetDetailResponse, SqueezeScoreBreakdown } from "../types/market";
import { formatPct, formatPrice, formatUsd, regimeBadge } from "../utils/format";

interface ScoreBreakdownCardProps {
  detail: AssetDetailResponse;
}

const FACTORS: Array<{ key: keyof SqueezeScoreBreakdown; label: string; max: number }> = [
  { key: "funding_crowding", label: "Funding Crowding", max: 26 },
  { key: "oi_buildup_pressure", label: "OI Buildup", max: 22 },
  { key: "taker_cvd_absorption", label: "Taker / CVD", max: 18 },
  { key: "cluster_proximity_fuel", label: "Cluster Fuel", max: 16 },
  { key: "orderbook_vacuum", label: "Book Vacuum", max: 10 },
  { key: "cross_venue_divergence", label: "Venue Spread", max: 8 },
];

export function ScoreBreakdownCard({ detail }: ScoreBreakdownCardProps) {
  const f = detail.features;
  const badge = regimeBadge(f.regime);
  const isShortDom = detail.short_squeeze_score >= detail.long_squeeze_score;
  const activeBreakdown = isShortDom ? detail.breakdown_short : detail.breakdown_long;

  return (
    <div className="framer-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-white tracking-tight">
              {detail.base}
              <span className="text-zinc-500 font-normal text-sm ml-1.5">PERP</span>
            </h1>
            <span className={`text-[11px] px-2.5 py-0.5 rounded-full border font-medium ${badge.cls}`}>
              {badge.label}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-4 font-mono-num">
            <span className="text-2xl font-bold text-white tracking-tight">
              {formatPrice(f.price)}
            </span>
            <span
              className={`text-xs font-medium ${
                f.price_change_24h_pct >= 0 ? "text-[#00E599]" : "text-[#FF4D6D]"
              }`}
            >
              {formatPct(f.price_change_24h_pct)} 24h
            </span>
            <span className="text-xs text-zinc-400">
              OI <strong className="text-zinc-200 font-medium">{formatUsd(f.oi_total_usd)}</strong>{" "}
              <span className={f.oi_change_4h_pct >= 0 ? "text-zinc-300" : "text-zinc-500"}>
                ({formatPct(f.oi_change_4h_pct)} 4h)
              </span>
            </span>
            <span className="text-xs text-zinc-400">
              Fund{" "}
              <strong
                className={`font-medium ${
                  f.weighted_funding_8h_pct < 0 ? "text-[#00E599]" : "text-zinc-200"
                }`}
              >
                {f.weighted_funding_8h_pct >= 0 ? "+" : ""}
                {f.weighted_funding_8h_pct.toFixed(4)}%
              </strong>{" "}
              <span className="text-zinc-500">(Z {f.funding_zscore.toFixed(2)})</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="framer-well rounded-xl px-4 py-2.5 min-w-[126px] border-[#00E599]/20">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
              Short Squeeze
            </div>
            <div className="text-2xl font-bold font-mono-num text-[#00E599] mt-0.5">
              {detail.short_squeeze_score.toFixed(1)}
            </div>
          </div>
          <div className="framer-well rounded-xl px-4 py-2.5 min-w-[126px] border-[#FF4D6D]/20">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
              Long Flush
            </div>
            <div className="text-2xl font-bold font-mono-num text-[#FF4D6D] mt-0.5">
              {detail.long_squeeze_score.toFixed(1)}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 mb-2.5">
          <span>
            {isShortDom ? "Short Squeeze" : "Long Flush"} Factor Attribution
          </span>
          <span className="font-mono-num">
            Taker B/S {f.taker_buy_sell_ratio_1h.toFixed(2)}x · Whale L/S{" "}
            {f.top_trader_ls_ratio.toFixed(2)} vs Retail {f.global_ls_ratio.toFixed(2)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {FACTORS.map((fac) => {
            const val = activeBreakdown[fac.key];
            const pct = Math.min(100, (val / fac.max) * 100);
            return (
              <div key={fac.key} className="framer-well rounded-xl p-2.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400 truncate">{fac.label}</span>
                  <span className="font-mono-num text-zinc-200 font-medium">
                    {val.toFixed(1)}/{fac.max}
                  </span>
                </div>
                <div className="mt-2 h-1 bg-white/[0.06] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isShortDom ? "bg-[#00E599]" : "bg-[#FF4D6D]"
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
