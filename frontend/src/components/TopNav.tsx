import { Activity, Flame, RefreshCw, ShieldAlert, Zap } from "lucide-react";
import type { LiveLiquidationEvent, ScannerRow } from "../types/market";
import { formatUsd } from "../utils/format";
import type { ChartInterval } from "./PriceClusterChart";

interface TopNavProps {
  scanner: ScannerRow[];
  liquidations: LiveLiquidationEvent[];
  wsConnected: boolean;
  interval: ChartInterval;
  onIntervalChange: (iv: ChartInterval) => void;
  onSelectBase: (base: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
}

export function TopNav({
  scanner,
  liquidations,
  wsConnected,
  interval,
  onIntervalChange,
  onSelectBase,
  onRefresh,
  refreshing,
}: TopNavProps) {
  const totalOi = scanner.reduce((acc, r) => acc + r.oi_total_usd, 0);
  const topShort = [...scanner].sort((a, b) => b.short_squeeze_score - a.short_squeeze_score)[0];
  const topLong = [...scanner].sort((a, b) => b.long_squeeze_score - a.long_squeeze_score)[0];

  const shortLiqSum = liquidations
    .filter((l) => l.side === "SHORT_LIQ")
    .reduce((a, b) => a + b.notional_usd, 0);
  const longLiqSum = liquidations
    .filter((l) => l.side === "LONG_LIQ")
    .reduce((a, b) => a + b.notional_usd, 0);

  return (
    <header className="border-b border-slate-800/90 bg-[#0a0e16]/95 backdrop-blur-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500/25 to-cyan-500/20 border border-emerald-500/40 flex items-center justify-center shadow-sm shadow-emerald-500/10">
            <Zap className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-tight text-sm text-white">SQUEEZERADAR</span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                AI QUANT
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-none mt-0.5">
              4-Venue Microstructure &amp; Liquidation Engine ({scanner.length} Perps)
            </p>
          </div>
        </div>

        <div
          className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border ${
            wsConnected
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-amber-500/10 border-amber-500/30 text-amber-300"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              wsConnected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
            }`}
          />
          {wsConnected ? "LIVE BN·BB·OKX·HL" : "RECONNECTING"}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-800 flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-sky-400" />
          <span className="text-slate-400">Tracked OI:</span>
          <span className="font-mono-num font-semibold text-slate-100">{formatUsd(totalOi)}</span>
        </div>

        <div className="px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-800 flex items-center gap-2">
          <span className="text-slate-400">Tape:</span>
          <span className="font-mono-num text-emerald-400 font-medium">
            S {formatUsd(shortLiqSum)}
          </span>
          <span className="text-slate-600">/</span>
          <span className="font-mono-num text-rose-400 font-medium">
            L {formatUsd(longLiqSum)}
          </span>
        </div>

        {topShort && (
          <button
            onClick={() => onSelectBase(topShort.base)}
            className="px-2.5 py-1 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 flex items-center gap-1.5 transition cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-emerald-200 font-medium">Top Short Sq:</span>
            <span className="font-mono-num font-bold text-emerald-300">
              {topShort.base} ({topShort.short_squeeze_score.toFixed(0)})
            </span>
          </button>
        )}

        {topLong && (
          <button
            onClick={() => onSelectBase(topLong.base)}
            className="px-2.5 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 flex items-center gap-1.5 transition cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-rose-200 font-medium">Top Flush:</span>
            <span className="font-mono-num font-bold text-rose-300">
              {topLong.base} ({topLong.long_squeeze_score.toFixed(0)})
            </span>
          </button>
        )}

        <div className="flex items-center bg-slate-900 border border-slate-800 rounded-md p-0.5">
          {(["15m", "1h", "4h", "1d"] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => onIntervalChange(tf)}
              className={`px-2 py-0.5 text-[11px] font-mono-num rounded transition cursor-pointer ${
                interval === tf
                  ? "bg-slate-700 text-white font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="p-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer disabled:opacity-50"
          title="Force refresh multi-venue scanner"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-emerald-400" : ""}`} />
        </button>
      </div>
    </header>
  );
}
