import type { VenueSnapshot } from "../types/market";
import { formatPrice, formatUsd } from "../utils/format";

interface CrossVenueMatrixProps {
  venues: VenueSnapshot[];
  dispersionBps: number;
  avgBasisBps: number;
}

const VENUE_LABELS: Record<VenueSnapshot["venue"], { name: string; tag: string }> = {
  binance: { name: "Binance Futures", tag: "CEX" },
  bybit: { name: "Bybit Linear", tag: "CEX" },
  okx: { name: "OKX Swap", tag: "CEX" },
  hyperliquid: { name: "Hyperliquid", tag: "ON-CHAIN" },
};

export function CrossVenueMatrix({ venues, dispersionBps, avgBasisBps }: CrossVenueMatrixProps) {
  const totalOi = venues.reduce((a, b) => a + b.open_interest_usd, 0) || 1;

  return (
    <div className="bg-[#0b0f17] border border-slate-800/80 rounded-xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Cross-Venue Microstructure Matrix
          </h3>
          <p className="text-[10px] text-slate-500">
            Funding normalized to 8h · Mark-Index Basis in bps
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono-num">
          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
            Spread: {dispersionBps.toFixed(2)} bps
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
            Basis: {avgBasisBps >= 0 ? "+" : ""}
            {avgBasisBps.toFixed(2)} bps
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px] font-mono-num">
          <thead>
            <tr className="text-slate-500 border-b border-slate-800/80">
              <th className="py-1.5 font-medium">Venue</th>
              <th className="py-1.5 font-medium text-right">Mark</th>
              <th className="py-1.5 font-medium text-right">8h Funding</th>
              <th className="py-1.5 font-medium text-right">OI (Share)</th>
              <th className="py-1.5 font-medium text-right">24h Vol</th>
              <th className="py-1.5 font-medium text-right">Basis</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50">
            {venues.map((v) => {
              const meta = VENUE_LABELS[v.venue];
              const share = (v.open_interest_usd / totalOi) * 100;
              return (
                <tr key={v.venue} className="hover:bg-slate-900/50">
                  <td className="py-2 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-sans font-medium text-slate-200">{meta.name}</span>
                      <span
                        className={`text-[9px] px-1 rounded ${
                          meta.tag === "ON-CHAIN"
                            ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {meta.tag}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 text-right text-slate-200">{formatPrice(v.mark_price)}</td>
                  <td
                    className={`py-2 text-right font-semibold ${
                      v.funding_rate_8h_pct < 0
                        ? "text-emerald-400"
                        : v.funding_rate_8h_pct > 0.015
                          ? "text-rose-400"
                          : "text-slate-300"
                    }`}
                  >
                    {v.funding_rate_8h_pct >= 0 ? "+" : ""}
                    {v.funding_rate_8h_pct.toFixed(4)}%
                  </td>
                  <td className="py-2 text-right text-slate-200">
                    {formatUsd(v.open_interest_usd)}{" "}
                    <span className="text-slate-500">({share.toFixed(0)}%)</span>
                  </td>
                  <td className="py-2 text-right text-slate-400">{formatUsd(v.volume_24h_usd)}</td>
                  <td
                    className={`py-2 text-right ${
                      v.basis_bps >= 0 ? "text-sky-300" : "text-amber-300"
                    }`}
                  >
                    {v.basis_bps >= 0 ? "+" : ""}
                    {v.basis_bps.toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
