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
    <div className="framer-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs font-semibold text-white">Cross-Venue Microstructure</h3>
          <p className="text-[11px] text-zinc-500">
            8h-normalized funding · Mark vs Index basis
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono-num">
          <span className="px-2.5 py-1 rounded-full framer-pill text-zinc-300">
            Spread {dispersionBps.toFixed(2)} bps
          </span>
          <span className="px-2.5 py-1 rounded-full framer-pill text-zinc-300">
            Basis {avgBasisBps >= 0 ? "+" : ""}
            {avgBasisBps.toFixed(2)} bps
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px] font-mono-num">
          <thead>
            <tr className="text-zinc-500 border-b border-white/[0.06]">
              <th className="py-2 font-medium">Venue</th>
              <th className="py-2 font-medium text-right">Mark</th>
              <th className="py-2 font-medium text-right">8h Funding</th>
              <th className="py-2 font-medium text-right">OI (Share)</th>
              <th className="py-2 font-medium text-right">24h Vol</th>
              <th className="py-2 font-medium text-right">Basis</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {venues.map((v) => {
              const meta = VENUE_LABELS[v.venue];
              const share = (v.open_interest_usd / totalOi) * 100;
              return (
                <tr key={v.venue} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="font-sans font-medium text-zinc-200">{meta.name}</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded framer-pill text-zinc-400">
                        {meta.tag}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 text-right text-zinc-200">{formatPrice(v.mark_price)}</td>
                  <td
                    className={`py-2.5 text-right font-semibold ${
                      v.funding_rate_8h_pct < 0
                        ? "text-[#00E599]"
                        : v.funding_rate_8h_pct > 0.015
                          ? "text-[#FF4D6D]"
                          : "text-zinc-300"
                    }`}
                  >
                    {v.funding_rate_8h_pct >= 0 ? "+" : ""}
                    {v.funding_rate_8h_pct.toFixed(4)}%
                  </td>
                  <td className="py-2.5 text-right text-zinc-200">
                    {formatUsd(v.open_interest_usd)}{" "}
                    <span className="text-zinc-500">({share.toFixed(0)}%)</span>
                  </td>
                  <td className="py-2.5 text-right text-zinc-400">{formatUsd(v.volume_24h_usd)}</td>
                  <td className="py-2.5 text-right text-zinc-300">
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
