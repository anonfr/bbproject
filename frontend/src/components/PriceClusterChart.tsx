import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineStyle,
  createChart,
  type UTCTimestamp,
} from "lightweight-charts";
import type { CandleBar, LiquidationCluster } from "../types/market";
import { formatUsd } from "../utils/format";

interface PriceClusterChartProps {
  symbol: string;
  candles: CandleBar[];
  clusters: LiquidationCluster[];
}

export function PriceClusterChart({ symbol, candles, clusters }: PriceClusterChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: "#0b0f17" },
        textColor: "#94a3b8",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(30, 41, 59, 0.45)" },
        horzLines: { color: "rgba(30, 41, 59, 0.45)" },
      },
      crosshair: {
        vertLine: { color: "#475569", width: 1, style: LineStyle.Dashed },
        horzLine: { color: "#475569", width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: "#1e293b",
        scaleMargins: { top: 0.1, bottom: 0.22 },
      },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: true,
        secondsVisible: false,
      },
      width: el.clientWidth,
      height: el.clientHeight,
    });

    const lastPx = candles[candles.length - 1].close;
    const precision = lastPx < 0.001 ? 8 : lastPx < 0.1 ? 5 : lastPx < 10 ? 4 : 2;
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
      scaleMargins: { top: 0.82, bottom: 0.0 },
    });

    cvdSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: Math.abs(c.cvd_delta),
        color: c.cvd_delta >= 0 ? "rgba(16, 185, 129, 0.38)" : "rgba(244, 63, 94, 0.38)",
      }))
    );

    // Overlay top 3 Short Liquidation Magnets (above price) & top 3 Long Liquidation Magnets (below price)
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
        color: idx === 0 ? "#34d399" : "rgba(52, 211, 153, 0.55)",
        lineWidth: idx === 0 ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `SHORT LIQ ${formatUsd(c.estimated_usd)} (${c.dominant_leverage.split(" ")[0]})`,
      });
    });

    topLong.forEach((c, idx) => {
      candleSeries.createPriceLine({
        price: c.price,
        color: idx === 0 ? "#fb7185" : "rgba(251, 113, 133, 0.55)",
        lineWidth: idx === 0 ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `LONG LIQ ${formatUsd(c.estimated_usd)} (${c.dominant_leverage.split(" ")[0]})`,
      });
    });

    chart.timeScale().fitContent();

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
      chart.remove();
    };
  }, [candles, clusters, symbol]);

  return (
    <div className="bg-[#0b0f17] border border-slate-800/80 rounded-xl overflow-hidden flex flex-col">
      <div className="px-3.5 py-2 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-200">{symbol} Price + Liquidation Magnets</span>
          <span className="text-[10px] text-slate-500">Bottom bars: Taker CVD Impulse</span>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-mono-num">
          <span className="flex items-center gap-1 text-emerald-300">
            <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" /> Short Liq Magnets (Upside Fuel)
          </span>
          <span className="flex items-center gap-1 text-rose-300">
            <span className="w-2.5 h-0.5 bg-rose-400 inline-block" /> Long Liq Magnets (Downside Fuel)
          </span>
        </div>
      </div>
      <div ref={containerRef} className="w-full h-[350px]" />
    </div>
  );
}
