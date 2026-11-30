import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { ScannerRow } from "../types/market";
import { formatPct, formatPrice, formatUsd, regimeBadge } from "../utils/format";

interface SqueezeScannerProps {
  rows: ScannerRow[];
  selectedBase: string;
  onSelect: (base: string) => void;
}

export function SqueezeScanner({ rows, selectedBase, onSelect }: SqueezeScannerProps) {
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"ALL" | "SHORT" | "LONG">("ALL");

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return [...rows]
      .filter((r) => (!q || r.base.includes(q)))
      .filter((r) => {
        if (filterMode === "SHORT") return r.short_squeeze_score >= r.long_squeeze_score;
        if (filterMode === "LONG") return r.long_squeeze_score > r.short_squeeze_score;
        return true;
      })
      .sort((a, b) => {
        if (filterMode === "SHORT") return b.short_squeeze_score - a.short_squeeze_score;
        if (filterMode === "LONG") return b.long_squeeze_score - a.long_squeeze_score;
        return (
          Math.max(b.short_squeeze_score, b.long_squeeze_score) -
          Math.max(a.short_squeeze_score, a.long_squeeze_score)
        );
      });
  }, [rows, query, filterMode]);

  return (
    <aside className="bg-[#0b0f17] border border-slate-800/80 rounded-xl flex flex-col overflow-hidden h-full">
      <div className="p-3 border-b border-slate-800/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Squeeze Radar ({rows.length})
          </h2>
          <span className="text-[10px] text-slate-500 font-mono-num">OI · Funding · OB</span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter ticker (BTC, INJ, SUI...)"
            className="w-full bg-slate-900/90 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 bg-slate-900/80 p-0.5 rounded-lg border border-slate-800/80 text-[11px]">
          {(
            [
              ["ALL", "All"],
              ["SHORT", "Short Sq"],
              ["LONG", "Long Flush"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setFilterMode(mode)}
              className={`py-1 rounded-md font-medium transition cursor-pointer ${
                filterMode === mode
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {rows.length === 0 ? "Streaming 4-venue market state..." : "No matching symbols"}
          </div>
        ) : (
          filtered.map((row) => {
            const active = row.base === selectedBase;
            const badge = regimeBadge(row.regime);
            const isShortDom = row.short_squeeze_score >= row.long_squeeze_score;
            const topScore = Math.max(row.short_squeeze_score, row.long_squeeze_score);

            return (
              <button
                key={row.base}
                onClick={() => onSelect(row.base)}
                className={`w-full text-left px-3 py-2.5 transition cursor-pointer ${
                  active
                    ? "bg-emerald-500/10 border-l-2 border-l-emerald-400"
                    : "hover:bg-slate-800/40 border-l-2 border-l-transparent"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-white">{row.base}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded border font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num text-xs font-semibold text-slate-200">
                      {formatPrice(row.price)}
                    </div>
                    <div
                      className={`font-mono-num text-[10px] ${
                        row.price_change_24h_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatPct(row.price_change_24h_pct)}
                    </div>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 font-mono-num">
                  <span>OI {formatUsd(row.oi_total_usd)} ({formatPct(row.oi_change_4h_pct, 1)})</span>
                  <span
                    className={
                      row.weighted_funding_8h_pct < 0 ? "text-emerald-400" : "text-amber-300"
                    }
                  >
                    F: {row.weighted_funding_8h_pct >= 0 ? "+" : ""}
                    {row.weighted_funding_8h_pct.toFixed(4)}%
                  </span>
                </div>

                <div className="mt-1.5 grid grid-cols-2 gap-2 items-center">
                  <div>
                    <div className="flex justify-between text-[10px] mb-0.5">
                      <span className="text-emerald-400/90">Short Sq</span>
                      <span className="font-mono-num font-semibold text-emerald-300">
                        {row.short_squeeze_score.toFixed(0)}
                      </span>
                    </div>
                    <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 rounded-full"
                        style={{ width: `${Math.min(100, row.short_squeeze_score)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] mb-0.5">
                      <span className="text-rose-400/90">Long Flush</span>
                      <span className="font-mono-num font-semibold text-rose-300">
                        {row.long_squeeze_score.toFixed(0)}
                      </span>
                    </div>
                    <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-400 rounded-full"
                        style={{ width: `${Math.min(100, row.long_squeeze_score)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {topScore >= 45 && (
                  <div className="mt-1 text-[10px] font-mono-num text-slate-400">
                    Magnet:{" "}
                    <span className={isShortDom ? "text-emerald-300" : "text-rose-300"}>
                      {row.nearest_magnet_pct !== null ? formatPct(row.nearest_magnet_pct, 1) : "—"} (
                      {formatUsd(row.nearest_magnet_usd)})
                    </span>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
