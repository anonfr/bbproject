import { useEffect, useMemo, useRef } from "react";
import { Maximize2, Minimize2, RotateCcw } from "lucide-react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";
import type { CandleBar, LiquidationCluster } from "../types/market";
import { formatUsd } from "../utils/format";

export type ChartInterval = "15m" | "1h" | "4h" | "1d";

interface PriceClusterChartProps {
  symbol: string;
  interval: ChartInterval;
  onIntervalChange: (iv: ChartInterval) => void;
  candles: CandleBar[];
  clusters: LiquidationCluster[];
  loading?: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
}

const MIN_GAP_PCT_BY_TF: Record<ChartInterval, number> = {
  "15m": 1.4,
  "1h": 2.8,
  "4h": 5.0,
  "1d": 9.0,
};

/** Pick top N clusters by USD size while enforcing minimum % price separation so labels never stack. */
function pickSpacedClusters(
  clusters: LiquidationCluster[],
  side: "short_liq" | "long_liq",
  maxCount: number,
  minGapPct: number
): LiquidationCluster[] {
  const candidates = [...clusters]
    .filter((c) => c.side === side)
    .sort((a, b) => b.estimated_usd - a.estimated_usd);

  const picked: LiquidationCluster[] = [];
  for (const c of candidates) {
    const tooClose = picked.some(
      (p) => (Math.abs(c.price - p.price) / Math.max(p.price, 1e-12)) * 100 < minGapPct
    );
    if (!tooClose) {
      picked.push(c);
      if (picked.length >= maxCount) break;
    }
  }
  return picked;
}

export function PriceClusterChart({
  symbol,
  interval,
  onIntervalChange,
  candles,
  clusters,
  loading = false,
  expanded,
  onToggleExpand,
}: PriceClusterChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const historyDays = useMemo(() => {
    if (candles.length < 2) return "0d";
    const days = (candles[candles.length - 1].time - candles[0].time) / 86400;
    return days >= 365 ? `${(days / 365).toFixed(1)}y` : `${days.toFixed(1)}d`;
  }, [candles]);

  const zoomBars = (bars: number | "ALL") => {
    const chart = chartRef.current;
    if (!chart || candles.length === 0) return;
    if (bars === "ALL") {
      chart.timeScale().fitContent();
    } else {
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, candles.length - bars),
        to: candles.length + 4,
      });
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: "#090a0f" },
        textColor: "#71717a",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.03)" },
        horzLines: { color: "rgba(255, 255, 255, 0.035)" },
      },
      crosshair: {
        vertLine: { color: "rgba(255,255,255,0.22)", width: 1, style: LineStyle.Dashed },
        horzLine: { color: "rgba(255,255,255,0.22)", width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.06)",
        scaleMargins: { top: 0.08, bottom: 0.18 },
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.06)",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
        barSpacing: 7,
      },
      width: el.clientWidth,
      height: el.clientHeight,
    });
    chartRef.current = chart;

    const lastPx = candles[candles.length - 1].close;
    const precision = lastPx < 0.0001 ? 8 : lastPx < 0.01 ? 6 : lastPx < 1 ? 5 : lastPx < 100 ? 4 : 2;
    const minMove = Math.pow(10, -precision);

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#00E599",
      downColor: "#FF4D6D",
      borderVisible: false,
      wickUpColor: "#00E599",
      wickDownColor: "#FF4D6D",
      priceFormat: { type: "price", precision, minMove },
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const cvdSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: "",
      priceFormat: { type: "volume" },
    });
    cvdSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.85, bottom: 0.0 },
    });
    cvdSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: Math.abs(c.cvd_delta),
        color: c.cvd_delta >= 0 ? "rgba(0, 229, 153, 0.28)" : "rgba(255, 77, 109, 0.28)",
      }))
    );

    const minGap = MIN_GAP_PCT_BY_TF[interval] ?? 2.5;
    const topShort = pickSpacedClusters(clusters, "short_liq", 3, minGap);
    const topLong = pickSpacedClusters(clusters, "long_liq", 3, minGap);

    topShort.forEach((c, idx) => {
      candleSeries.createPriceLine({
        price: c.price,
        color: idx === 0 ? "#00E599" : "rgba(0, 229, 153, 0.45)",
        lineWidth: idx === 0 ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `S-LIQ ${formatUsd(c.estimated_usd)} · ${c.dominant_leverage.split(" ")[0]}`,
      });
    });

    topLong.forEach((c, idx) => {
      candleSeries.createPriceLine({
        price: c.price,
        color: idx === 0 ? "#FF4D6D" : "rgba(255, 77, 109, 0.45)",
        lineWidth: idx === 0 ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `L-LIQ ${formatUsd(c.estimated_usd)} · ${c.dominant_leverage.split(" ")[0]}`,
      });
    });

    chart.timeScale().setVisibleLogicalRange({
      from: Math.max(0, candles.length - 160),
      to: candles.length + 4,
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chartRef.current = null;
      chart.remove();
    };
  }, [candles, clusters, symbol, interval]);

  return (
    <div className="framer-card rounded-2xl overflow-hidden flex flex-col relative">
      <div className="px-4 py-3 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-white tracking-tight">{symbol}</span>
          <span className="text-[11px] font-mono-num text-zinc-500">
            {candles.length} bars · {historyDays}
          </span>

          <div className="flex items-center p-0.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
            {(["15m", "1h", "4h", "1d"] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => onIntervalChange(tf)}
                className={`px-2.5 py-0.5 text-[11px] font-mono-num rounded-md transition cursor-pointer ${
                  interval === tf
                    ? "bg-white/[0.1] text-white font-semibold"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <div className="hidden sm:flex items-center gap-3 mr-2 text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-0.5 bg-[#00E599] inline-block" /> Short Liq
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-0.5 bg-[#FF4D6D] inline-block" /> Long Liq
            </span>
          </div>

          <div className="flex items-center p-0.5 rounded-lg bg-white/[0.03] border border-white/[0.06] font-mono-num text-[10px]">
            <button
              onClick={() => zoomBars(100)}
              className="px-2 py-0.5 text-zinc-400 hover:text-white rounded cursor-pointer"
            >
              100B
            </button>
            <button
              onClick={() => zoomBars(300)}
              className="px-2 py-0.5 text-zinc-400 hover:text-white rounded cursor-pointer"
            >
              300B
            </button>
            <button
              onClick={() => zoomBars("ALL")}
              className="px-2 py-0.5 text-zinc-400 hover:text-white rounded cursor-pointer"
            >
              All
            </button>
          </div>

          <button
            onClick={() => zoomBars(160)}
            className="framer-pill hover:bg-white/[0.07] p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            title="Reset zoom"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <button
            onClick={onToggleExpand}
            className="framer-pill hover:bg-white/[0.07] flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-zinc-300 cursor-pointer text-[11px]"
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span>{expanded ? "Split" : "Expand"}</span>
          </button>
        </div>
      </div>

      <div className="relative">
        <div
          ref={containerRef}
          className={`w-full transition-all ${expanded ? "h-[600px]" : "h-[490px]"}`}
        />
        {loading && (
          <div className="absolute inset-0 bg-[#050507]/60 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
            <div className="framer-pill px-3.5 py-1.5 rounded-full text-xs text-zinc-200 font-mono-num">
              Recalculating {interval} liquidity levels...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
