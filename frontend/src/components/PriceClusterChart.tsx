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
import type { ThemeMode } from "./TopNav";

export type ChartInterval = "15m" | "1h" | "4h" | "1d";

interface PriceClusterChartProps {
  symbol: string;
  interval: ChartInterval;
  onIntervalChange: (iv: ChartInterval) => void;
  candles: CandleBar[];
  clusters: LiquidationCluster[];
  theme: ThemeMode;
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
  theme,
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

    const isLight = theme === "light";
    const bgColor = isLight ? "#ffffff" : "#111114";
    const textColor = isLight ? "#64748b" : "#71717a";
    const gridColor = isLight ? "rgba(15, 23, 42, 0.05)" : "rgba(255, 255, 255, 0.04)";
    const borderColor = isLight ? "#e2e5ea" : "#27272a";
    const upColor = isLight ? "#059669" : "#10b981";
    const downColor = isLight ? "#e11d48" : "#f43f5e";

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: bgColor },
        textColor,
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      crosshair: {
        vertLine: { color: isLight ? "#94a3b8" : "#52525b", width: 1, style: LineStyle.Dashed },
        horzLine: { color: isLight ? "#94a3b8" : "#52525b", width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor,
        scaleMargins: { top: 0.08, bottom: 0.18 },
      },
      timeScale: {
        borderColor,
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
      upColor,
      downColor,
      borderVisible: false,
      wickUpColor: upColor,
      wickDownColor: downColor,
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
        color:
          c.cvd_delta >= 0
            ? isLight
              ? "rgba(5, 150, 105, 0.25)"
              : "rgba(16, 185, 129, 0.3)"
            : isLight
              ? "rgba(225, 29, 72, 0.24)"
              : "rgba(244, 63, 94, 0.3)",
      }))
    );

    const minGap = MIN_GAP_PCT_BY_TF[interval] ?? 2.5;
    const topShort = pickSpacedClusters(clusters, "short_liq", 3, minGap);
    const topLong = pickSpacedClusters(clusters, "long_liq", 3, minGap);

    topShort.forEach((c, idx) => {
      candleSeries.createPriceLine({
        price: c.price,
        color: idx === 0 ? upColor : isLight ? "rgba(5, 150, 105, 0.5)" : "rgba(16, 185, 129, 0.5)",
        lineWidth: idx === 0 ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `S-LIQ ${formatUsd(c.estimated_usd)} · ${c.dominant_leverage.split(" ")[0]}`,
      });
    });

    topLong.forEach((c, idx) => {
      candleSeries.createPriceLine({
        price: c.price,
        color: idx === 0 ? downColor : isLight ? "rgba(225, 29, 72, 0.5)" : "rgba(244, 63, 94, 0.5)",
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
  }, [candles, clusters, symbol, interval, theme]);

  return (
    <div className="panel overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 hairline-b flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-[var(--text-primary)]">{symbol}</span>
          <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
            {candles.length} bars · {historyDays}
          </span>

          <div className="flex items-center p-0.5 rounded-md panel-subtle">
            {(["15m", "1h", "4h", "1d"] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => onIntervalChange(tf)}
                className={`px-2 py-0.5 text-[11px] font-mono-num rounded transition cursor-pointer ${
                  interval === tf
                    ? "bg-[var(--bg-panel)] text-[var(--text-primary)] font-semibold shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <div className="hidden sm:flex items-center gap-3 mr-2 text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: "var(--bull)" }} />
              Short Liq
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: "var(--bear)" }} />
              Long Liq
            </span>
          </div>

          <div className="flex items-center p-0.5 rounded-md panel-subtle font-mono-num text-[10px]">
            <button
              onClick={() => zoomBars(100)}
              className="px-2 py-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded cursor-pointer"
            >
              100B
            </button>
            <button
              onClick={() => zoomBars(300)}
              className="px-2 py-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded cursor-pointer"
            >
              300B
            </button>
            <button
              onClick={() => zoomBars("ALL")}
              className="px-2 py-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded cursor-pointer"
            >
              All
            </button>
          </div>

          <button
            onClick={() => zoomBars(160)}
            className="panel-subtle hover:bg-[var(--bg-hover)] p-1.5 rounded-md text-[var(--text-secondary)] cursor-pointer"
            title="Reset zoom"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <button
            onClick={onToggleExpand}
            className="panel-subtle hover:bg-[var(--bg-hover)] flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[var(--text-secondary)] cursor-pointer text-[11px]"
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
          <div className="absolute inset-0 bg-[var(--bg-panel)]/70 flex items-center justify-center pointer-events-none">
            <div className="panel px-3 py-1.5 text-xs text-[var(--text-secondary)] font-mono-num">
              Loading {interval} levels...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
