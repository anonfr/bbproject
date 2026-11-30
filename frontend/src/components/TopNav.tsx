import { RefreshCw, Zap } from "lucide-react";
import type { LiveLiquidationEvent, ScannerRow } from "../types/market";
import { formatUsd } from "../utils/format";

export type WorkspaceTab = "terminal" | "intelligence" | "orderflow";

interface TopNavProps {
  scanner: ScannerRow[];
  liquidations: LiveLiquidationEvent[];
  wsConnected: boolean;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onSelectBase: (base: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
}

export function TopNav({
  scanner,
  liquidations,
  wsConnected,
  activeTab,
  onTabChange,
  onSelectBase,
  onRefresh,
  refreshing,
}: TopNavProps) {
  const totalOi = scanner.reduce((acc, r) => acc + r.oi_total_usd, 0);
  const topShort = [...scanner].sort((a, b) => b.short_squeeze_score - a.short_squeeze_score)[0];
  const topLong = [...scanner].sort((a, b) => b.long_squeeze_score - a.long_squeeze_score)[0];
  const tapeTotal = liquidations.reduce((a, b) => a + b.notional_usd, 0);

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-white/[0.06] bg-[#050507]/85 backdrop-blur-xl px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-lg bg-[#00E599]/10 border border-[#00E599]/30 flex items-center justify-center">
            <Zap className="w-3.5 h-3.5 text-[#00E599]" />
          </div>
          <span className="font-bold tracking-tight text-sm text-white">SqueezeRadar</span>
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border ${
              wsConnected
                ? "bg-white/[0.03] border-white/[0.08] text-zinc-300"
                : "bg-amber-500/10 border-amber-500/25 text-amber-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                wsConnected ? "bg-[#00E599] animate-pulse" : "bg-amber-400"
              }`}
            />
            {wsConnected ? "Live 4 Venues" : "Reconnecting"}
          </span>
        </div>

        {/* Framer Segmented Tab Switcher */}
        <nav className="hidden md:flex items-center p-0.5 rounded-lg bg-white/[0.03] border border-white/[0.06] text-xs">
          {(
            [
              ["terminal", "Terminal"],
              ["intelligence", "AI & Backtest"],
              ["orderflow", "Venues & Tape"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => onTabChange(id)}
              className={`px-3 py-1 rounded-md font-medium transition cursor-pointer ${
                activeTab === id
                  ? "bg-white/[0.09] text-white shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-2.5 text-xs">
        <div className="hidden xl:flex items-center gap-4 text-[11px] text-zinc-400 pr-2 border-r border-white/[0.07] font-mono-num">
          <span>
            OI <strong className="text-zinc-200 font-semibold">{formatUsd(totalOi)}</strong>
          </span>
          <span>
            Tape <strong className="text-zinc-200 font-semibold">{formatUsd(tapeTotal)}</strong>
          </span>
        </div>

        {topShort && (
          <button
            onClick={() => onSelectBase(topShort.base)}
            className="framer-pill hover:bg-white/[0.06] px-2.5 py-1 rounded-full flex items-center gap-1.5 transition cursor-pointer text-[11px]"
            title="Jump to top Short Squeeze setup"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#00E599]" />
            <span className="text-zinc-400 hidden sm:inline">Short Sq</span>
            <span className="font-mono-num font-semibold text-white">
              {topShort.base} {topShort.short_squeeze_score.toFixed(0)}
            </span>
          </button>
        )}

        {topLong && (
          <button
            onClick={() => onSelectBase(topLong.base)}
            className="framer-pill hover:bg-white/[0.06] px-2.5 py-1 rounded-full flex items-center gap-1.5 transition cursor-pointer text-[11px]"
            title="Jump to top Long Flush risk"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF4D6D]" />
            <span className="text-zinc-400 hidden sm:inline">Flush</span>
            <span className="font-mono-num font-semibold text-white">
              {topLong.base} {topLong.long_squeeze_score.toFixed(0)}
            </span>
          </button>
        )}

        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="framer-pill hover:bg-white/[0.07] p-1.5 rounded-lg text-zinc-300 transition cursor-pointer disabled:opacity-50"
          title="Refresh 53-pair multi-venue scanner"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#00E599]" : ""}`} />
        </button>
      </div>
    </header>
  );
}
