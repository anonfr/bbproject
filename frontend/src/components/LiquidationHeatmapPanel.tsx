import type { LiquidationCluster, OrderbookWallSummary } from "../types/market";
import { formatPct, formatPrice, formatUsd } from "../utils/format";

interface LiquidationHeatmapPanelProps {
  currentPrice: number;
  interval: string;
  clusters: LiquidationCluster[];
  orderbook: OrderbookWallSummary;
}

export function LiquidationHeatmapPanel({
  currentPrice,
  interval,
  clusters,
  orderbook,
}: LiquidationHeatmapPanelProps) {
  const shortClusters = [...clusters]
    .filter((c) => c.side === "short_liq")
    .sort((a, b) => b.price - a.price)
    .slice(0, 11);

  const longClusters = [...clusters]
    .filter((c) => c.side === "long_liq")
    .sort((a, b) => b.price - a.price)
    .slice(0, 11);

  const totalShortPool = clusters
    .filter((c) => c.side === "short_liq")
    .reduce((a, b) => a + b.estimated_usd, 0);
  const totalLongPool = clusters
    .filter((c) => c.side === "long_liq")
    .reduce((a, b) => a + b.estimated_usd, 0);

  return (
    <div className="framer-card rounded-2xl p-4 flex flex-col justify-between gap-3 h-[542px]">
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
        <div>
          <h3 className="text-xs font-semibold text-zinc-100">Liquidation Ladder</h3>
          <p className="text-[11px] text-zinc-500">{interval} structural pockets · decay adjusted</p>
        </div>
        <div className="text-right font-mono-num text-[10px]">
          <div className="text-[#00E599]">S {formatUsd(totalShortPool)}</div>
          <div className="text-[#FF4D6D]">L {formatUsd(totalLongPool)}</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pr-1 flex flex-col justify-center gap-1">
        <div className="space-y-1">
          {shortClusters.map((c, idx) => (
            <div key={`s-${idx}`} className="flex items-center gap-2 text-[11px] font-mono-num">
              <span className="w-[70px] text-zinc-400 shrink-0">{formatPrice(c.price)}</span>
              <div className="flex-1 h-4 bg-white/[0.03] rounded-md overflow-hidden relative flex items-center">
                <div
                  className="h-full bg-[#00E599]/35 transition-all"
                  style={{ width: `${Math.max(8, c.intensity * 100)}%`, opacity: 0.4 + c.swept_decay * 0.6 }}
                />
                <span className="absolute right-2 text-[10px] text-zinc-200">
                  {formatUsd(c.estimated_usd)} · {c.dominant_leverage.split(" ")[0]}
                </span>
              </div>
              <span className="w-11 text-right text-[#00E599] shrink-0">
                {formatPct(c.distance_pct, 1)}
              </span>
            </div>
          ))}
        </div>

        <div className="my-1.5 py-1.5 px-3 rounded-lg framer-well flex items-center justify-between text-[11px] font-mono-num">
          <span className="text-zinc-500 text-[10px]">SPOT</span>
          <span className="font-semibold text-white">{formatPrice(currentPrice)}</span>
          <span className="text-[10px] text-zinc-400">
            Vac {orderbook.ask_vacuum_ratio.toFixed(2)}x
          </span>
        </div>

        <div className="space-y-1">
          {longClusters.map((c, idx) => (
            <div key={`l-${idx}`} className="flex items-center gap-2 text-[11px] font-mono-num">
              <span className="w-[70px] text-zinc-400 shrink-0">{formatPrice(c.price)}</span>
              <div className="flex-1 h-4 bg-white/[0.03] rounded-md overflow-hidden relative flex items-center">
                <div
                  className="h-full bg-[#FF4D6D]/35 transition-all"
                  style={{ width: `${Math.max(8, c.intensity * 100)}%`, opacity: 0.4 + c.swept_decay * 0.6 }}
                />
                <span className="absolute right-2 text-[10px] text-zinc-200">
                  {formatUsd(c.estimated_usd)} · {c.dominant_leverage.split(" ")[0]}
                </span>
              </div>
              <span className="w-11 text-right text-[#FF4D6D] shrink-0">
                {formatPct(c.distance_pct, 1)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-2.5 border-t border-white/[0.06] grid grid-cols-2 gap-2 text-[10px] font-mono-num">
        <div className="framer-well rounded-lg p-2">
          <div className="text-zinc-500">±1% Depth</div>
          <div className="mt-0.5 flex justify-between">
            <span className="text-[#00E599]">B {formatUsd(orderbook.bid_depth_1pct_usd)}</span>
            <span className="text-[#FF4D6D]">A {formatUsd(orderbook.ask_depth_1pct_usd)}</span>
          </div>
        </div>
        <div className="framer-well rounded-lg p-2">
          <div className="text-zinc-500">Nearest Walls</div>
          <div className="mt-0.5 flex justify-between">
            <span className="text-[#FF4D6D]">
              A {orderbook.nearest_ask_wall_price ? formatPrice(orderbook.nearest_ask_wall_price) : "—"}
            </span>
            <span className="text-[#00E599]">
              B {orderbook.nearest_bid_wall_price ? formatPrice(orderbook.nearest_bid_wall_price) : "—"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
