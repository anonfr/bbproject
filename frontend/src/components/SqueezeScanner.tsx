import { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import type { ScannerRow } from "../types/market";
import { formatPct, formatPrice, formatUsd, regimeBadge } from "../utils/format";

interface SqueezeScannerProps {
  rows: ScannerRow[];
  selectedBase: string;
  onSelect: (base: string) => void;
}

type SortMode = "TOP" | "SHORT" | "LONG" | "OI";

export function SqueezeScanner({ rows, selectedBase, onSelect }: SqueezeScannerProps) {
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("TOP");

  const cleanQuery = query.trim().toUpperCase().replace("USDT", "");

  const filtered = useMemo(() => {
    return [...rows]
      .filter((r) => !cleanQuery || r.base.includes(cleanQuery))
      .sort((a, b) => {
        if (sortMode === "SHORT") return b.short_squeeze_score - a.short_squeeze_score;
        if (sortMode === "LONG") return b.long_squeeze_score - a.long_squeeze_score;
        if (sortMode === "OI") return Math.abs(b.oi_change_4h_pct) - Math.abs(a.oi_change_4h_pct);
        return (
          Math.max(b.short_squeeze_score, b.long_squeeze_score) -
          Math.max(a.short_squeeze_score, a.long_squeeze_score)
        );
      });
  }, [rows, cleanQuery, sortMode]);

  const exactMatchExists = rows.some((r) => r.base === cleanQuery);

  return (
    <aside className="bg-[#0a0e16] border border-slate-800/90 rounded-xl flex flex-col overflow-hidden h-full shadow-xl shadow-black/25">
      <div className="p-3 border-b border-slate-800/80 bg-[#0d121c] space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Squeeze Radar ({rows.length})
          </h2>
          <span className="text-[10px] text-slate-500 font-mono-num">50+ Perps · Live</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (cleanQuery) onSelect(cleanQuery);
          }}
          className="relative"
        >
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or type any perp (e.g. TAO, KAS)..."
            className="w-full bg-slate-900/95 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
          />
        </form>

        {cleanQuery && !exactMatchExists && (
          <button
            onClick={() => onSelect(cleanQuery)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs text-emerald-200 transition cursor-pointer"
          >
            <span>
              Analyze unlisted perp <strong>{cleanQuery}USDT</strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="grid grid-cols-4 gap-1 bg-slate-900/80 p-0.5 rounded-lg border border-slate-800/80 text-[10px]">
          {(
            [
              ["TOP", "Top"],
              ["SHORT", "Short Sq"],
              ["LONG", "Flush"],
              ["OI", "OI 4h Δ"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setSortMode(mode)}
              className={`py-1 rounded-md font-medium transition cursor-pointer ${
                sortMode === mode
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
            {rows.length === 0
              ? "Scanning 50+ multi-venue perpetuals..."
              : `No tracked pair matching "${cleanQuery}". Press Enter above to load on-demand.`}
          </div>
        ) : (
          filtered.map((row) => {
            const active = row.base === selectedBase;
            const badge = regimeBadge(row.regime);

            return (
              <button
                key={row.base}
                onClick={() => onSelect(row.base)}
                className={`w-full text-left px-3 py-2 transition cursor-pointer ${
                  active
                    ? "bg-emerald-500/12 border-l-2 border-l-emerald-400"
                    : "hover:bg-slate-800/40 border-l-2 border-l-transparent"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-xs text-white">{row.base}</span>
                    <span className={`text-[9px] px-1.5 py-0.2 rounded border font-medium truncate ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-[11px] font-semibold text-slate-200">
                      {formatPrice(row.price)}
                    </div>
                  </div>
                </div>

                <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 font-mono-num">
                  <span className={row.price_change_24h_pct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                    24h {formatPct(row.price_change_24h_pct, 1)}
                  </span>
                  <span>
                    OI {formatUsd(row.oi_total_usd)} ({formatPct(row.oi_change_4h_pct, 1)})
                  </span>
                  <span className={row.weighted_funding_8h_pct < 0 ? "text-emerald-400" : "text-amber-300"}>
                    {row.weighted_funding_8h_pct >= 0 ? "+" : ""}
                    {row.weighted_funding_8h_pct.toFixed(3)}%
                  </span>
                </div>

                <div className="mt-1.5 grid grid-cols-2 gap-2 items-center">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] text-emerald-400/90 w-5">SQ</span>
                    <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 rounded-full"
                        style={{ width: `${Math.min(100, row.short_squeeze_score)}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[10px] font-semibold text-emerald-300 w-5 text-right">
                      {row.short_squeeze_score.toFixed(0)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] text-rose-400/90 w-5">LQ</span>
                    <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-400 rounded-full"
                        style={{ width: `${Math.min(100, row.long_squeeze_score)}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[10px] font-semibold text-rose-300 w-5 text-right">
                      {row.long_squeeze_score.toFixed(0)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
