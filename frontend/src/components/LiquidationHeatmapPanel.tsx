import type { LiquidationCluster, OrderbookWallSummary } from "../types/market";
import { formatPct, formatPrice, formatUsd } from "../utils/format";

interface LiquidationHeatmapPanelProps {
  currentPrice: number;
  clusters: LiquidationCluster[];
  orderbook: OrderbookWallSummary;
}

export function LiquidationHeatmapPanel({
  currentPrice,
  clusters,
  orderbook,
}: LiquidationHeatmapPanelProps) {
  const shortClusters = [...clusters]
    .filter((c) => c.side === "short_liq")
    .sort((a, b) => b.price - a.price)
    .slice(0, 12);

  const longClusters = [...clusters]
    .filter((c) => c.side === "long_liq")
    .sort((a, b) => b.price - a.price)
    .slice(0, 12);

  const totalShortPool = clusters
    .filter((c) => c.side === "short_liq")
    .reduce((a, b) => a + b.estimated_usd, 0);
  const totalLongPool = clusters
    .filter((c) => c.side === "long_liq")
    .reduce((a, b) => a + b.estimated_usd, 0);

  return (
    <div className="bg-[#0a0e16] border border-slate-800/90 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 h-[544px] shadow-xl shadow-black/25">
      <div className="flex items-center justify-between border-b border-slate-800/70 pb-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Liquidation Ladder
          </h3>
          <p className="text-[10px] text-slate-500">
            10x–100x clusters · swept-decay adjusted
          </p>
        </div>
        <div className="text-right font-mono-num text-[10px]">
          <div className="text-emerald-300">S Pool: {formatUsd(totalShortPool)}</div>
          <div className="text-rose-300">L Pool: {formatUsd(totalLongPool)}</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pr-1 flex flex-col justify-center gap-1">
        <div className="space-y-1">
          {shortClusters.map((c, idx) => (
            <div key={`s-${idx}`} className="flex items-center gap-2 text-[11px] font-mono-num">
              <span className="w-[74px] text-slate-300 shrink-0">{formatPrice(c.price)}</span>
              <div className="flex-1 h-4 bg-slate-900/90 rounded overflow-hidden relative flex items-center">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500/75 to-cyan-400/80 transition-all"
                  style={{ width: `${Math.max(8, c.intensity * 100)}%`, opacity: 0.4 + c.swept_decay * 0.6 }}
                />
                <span className="absolute right-1.5 text-[10px] text-slate-100 drop-shadow">
                  {formatUsd(c.estimated_usd)} · {c.dominant_leverage.split(" ")[0]}
                </span>
              </div>
              <span className="w-11 text-right text-emerald-400 shrink-0">
                {formatPct(c.distance_pct, 1)}
              </span>
            </div>
          ))}
        </div>

        <div className="my-1.5 py-1.5 px-2.5 rounded-lg bg-slate-800/90 border border-slate-700 flex items-center justify-between text-[11px] font-mono-num">
          <span className="text-slate-400 uppercase text-[10px]">Spot</span>
          <span className="font-bold text-white">{formatPrice(currentPrice)}</span>
          <span className="text-[10px] text-sky-300">
            Vac: {orderbook.ask_vacuum_ratio.toFixed(2)}x
          </span>
        </div>

        <div className="space-y-1">
          {longClusters.map((c, idx) => (
            <div key={`l-${idx}`} className="flex items-center gap-2 text-[11px] font-mono-num">
              <span className="w-[74px] text-slate-300 shrink-0">{formatPrice(c.price)}</span>
              <div className="flex-1 h-4 bg-slate-900/90 rounded overflow-hidden relative flex items-center">
                <div
                  className="h-full bg-gradient-to-r from-rose-500/75 to-amber-400/75 transition-all"
                  style={{ width: `${Math.max(8, c.intensity * 100)}%`, opacity: 0.4 + c.swept_decay * 0.6 }}
                />
                <span className="absolute right-1.5 text-[10px] text-slate-100 drop-shadow">
                  {formatUsd(c.estimated_usd)} · {c.dominant_leverage.split(" ")[0]}
                </span>
              </div>
              <span className="w-11 text-right text-rose-400 shrink-0">
                {formatPct(c.distance_pct, 1)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[10px] font-mono-num">
        <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800/80">
          <div className="text-slate-400">±1% Book Depth</div>
          <div className="mt-0.5 flex justify-between">
            <span className="text-emerald-300">B {formatUsd(orderbook.bid_depth_1pct_usd)}</span>
            <span className="text-rose-300">A {formatUsd(orderbook.ask_depth_1pct_usd)}</span>
          </div>
        </div>
        <div className="bg-slate-900/80 rounded-lg p-2 border border-slate-800/80">
          <div className="text-slate-400">Nearest Walls</div>
          <div className="mt-0.5 flex justify-between">
            <span className="text-rose-300">
              A {orderbook.nearest_ask_wall_price ? formatPrice(orderbook.nearest_ask_wall_price) : "—"}
            </span>
            <span className="text-emerald-300">
              B {orderbook.nearest_bid_wall_price ? formatPrice(orderbook.nearest_bid_wall_price) : "—"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
