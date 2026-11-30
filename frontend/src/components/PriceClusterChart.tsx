import { useEffect, useRef } from "react";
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
  expanded: boolean;
  onToggleExpand: () => void;
}

export function PriceClusterChart({
  symbol,
  interval,
  onIntervalChange,
  candles,
  clusters,
  expanded,
  onToggleExpand,
}: PriceClusterChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const historyDays = (() => {
    if (candles.length < 2) return "0d";
    const spanSec = candles[candles.length - 1].time - candles[0].time;
    const days = spanSec / 86400;
    return days >= 365 ? `${(days / 365).toFixed(1)}y` : `${days.toFixed(1)}d`;
  })();

  const zoomBars = (bars: number | "ALL") => {
    const chart = chartRef.current;
    if (!chart || candles.length === 0) return;
    if (bars === "ALL") {
      chart.timeScale().fitContent();
    } else {
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, candles.length - bars),
        to: candles.length + 6,
      });
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: "#0a0e16" },
        textColor: "#94a3b8",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(30, 41, 59, 0.4)" },
        horzLines: { color: "rgba(30, 41, 59, 0.4)" },
      },
      crosshair: {
        vertLine: { color: "#475569", width: 1, style: LineStyle.Dashed },
        horzLine: { color: "#475569", width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: "#1e293b",
        scaleMargins: { top: 0.08, bottom: 0.2 },
      },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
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
      upColor: "#10b981",
      downColor: "#f43f5e",
      borderVisible: false,
      wickUpColor: "#10b981",
      wickDownColor: "#f43f5e",
      priceFormat: {
        type: "price",
        precision,
        minMove,
      },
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
      scaleMargins: { top: 0.84, bottom: 0.0 },
    });

    cvdSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: Math.abs(c.cvd_delta),
        color: c.cvd_delta >= 0 ? "rgba(16, 185, 129, 0.36)" : "rgba(244, 63, 94, 0.36)",
      }))
    );

    const topShort = [...clusters]
      .filter((c) => c.side === "short_liq")
      .sort((a, b) => b.estimated_usd - a.estimated_usd)
      .slice(0, 3);

    const topLong = [...clusters]
      .filter((c) => c.side === "long_liq")
      .sort((a, b) => b.estimated_usd - a.estimated_usd)
      .slice(0, 3);

    topShort.forEach((c, idx) => {
      candleSeries.createPriceLine({
        price: c.price,
        color: idx === 0 ? "#34d399" : "rgba(52, 211, 153, 0.5)",
        lineWidth: idx === 0 ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `SHORT LIQ ${formatUsd(c.estimated_usd)} (${c.dominant_leverage.split(" ")[0]})`,
      });
    });

    topLong.forEach((c, idx) => {
      candleSeries.createPriceLine({
        price: c.price,
        color: idx === 0 ? "#fb7185" : "rgba(251, 113, 133, 0.5)",
        lineWidth: idx === 0 ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `LONG LIQ ${formatUsd(c.estimated_usd)} (${c.dominant_leverage.split(" ")[0]})`,
      });
    });

    chart.timeScale().setVisibleLogicalRange({
      from: Math.max(0, candles.length - 160),
      to: candles.length + 6,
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
  }, [candles, clusters, symbol]);

  return (
    <div className="bg-[#0a0e16] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col shadow-xl shadow-black/30">
      <div className="px-4 py-2.5 border-b border-slate-800/80 bg-[#0d121c] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold tracking-wide text-white">{symbol}</span>
          <span className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-slate-800/90 text-slate-300 border border-slate-700/70">
            {candles.length} bars · {historyDays} history
          </span>

          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-md p-0.5">
            {(["15m", "1h", "4h", "1d"] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => onIntervalChange(tf)}
                className={`px-2 py-0.5 text-[11px] font-mono-num rounded transition cursor-pointer ${
                  interval === tf
                    ? "bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-num">
          <div className="hidden sm:flex items-center gap-3 mr-2">
            <span className="flex items-center gap-1 text-emerald-300">
              <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" /> Short Liq
            </span>
            <span className="flex items-center gap-1 text-rose-300">
              <span className="w-2.5 h-0.5 bg-rose-400 inline-block" /> Long Liq
            </span>
          </div>

          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-md p-0.5">
            <button
              onClick={() => zoomBars(96)}
              className="px-1.5 py-0.5 text-slate-400 hover:text-white rounded cursor-pointer"
              title="Zoom to ~96 recent bars"
            >
              Recent
            </button>
            <button
              onClick={() => zoomBars(300)}
              className="px-1.5 py-0.5 text-slate-400 hover:text-white rounded cursor-pointer"
              title="Zoom to 300 bars"
            >
              300B
            </button>
            <button
              onClick={() => zoomBars("ALL")}
              className="px-1.5 py-0.5 text-slate-400 hover:text-white rounded cursor-pointer"
              title="Fit all 1000 bars"
            >
              All ({historyDays})
            </button>
          </div>

          <button
            onClick={() => zoomBars(160)}
            className="p-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            title="Reset chart zoom"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <button
            onClick={onToggleExpand}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 cursor-pointer"
            title={expanded ? "Restore side-by-side layout" : "Expand chart full width"}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span>{expanded ? "Split" : "Expand"}</span>
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full transition-all ${expanded ? "h-[620px]" : "h-[500px]"}`}
      />
    </div>
  );
}
