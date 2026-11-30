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
    <aside className="framer-card rounded-2xl flex flex-col overflow-hidden h-full">
      <div className="p-3.5 border-b border-white/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wide text-zinc-200">
            Markets <span className="text-zinc-500 font-mono-num ml-1">{rows.length}</span>
          </h2>
          <span className="text-[10px] text-zinc-500">Rank by squeeze</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (cleanQuery) onSelect(cleanQuery);
          }}
          className="relative"
        >
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ticker..."
            className="w-full bg-white/[0.03] border border-white/[0.07] rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-white/25 transition"
          />
        </form>

        {cleanQuery && !exactMatchExists && (
          <button
            onClick={() => onSelect(cleanQuery)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#00E599]/10 hover:bg-[#00E599]/15 border border-[#00E599]/25 text-xs text-[#00E599] transition cursor-pointer"
          >
            <span>Load {cleanQuery}USDT</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="grid grid-cols-4 gap-1 bg-white/[0.025] p-0.5 rounded-lg border border-white/[0.05] text-[10px]">
          {(
            [
              ["TOP", "Top"],
              ["SHORT", "Short"],
              ["LONG", "Flush"],
              ["OI", "OI Δ"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setSortMode(mode)}
              className={`py-1 rounded-md font-medium transition cursor-pointer ${
                sortMode === mode
                  ? "bg-white/[0.09] text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500">
            {rows.length === 0
              ? "Loading 53-pair derivatives feed..."
              : `Press Enter to inspect ${cleanQuery}USDT`}
          </div>
        ) : (
          filtered.map((row) => {
            const active = row.base === selectedBase;
            const badge = regimeBadge(row.regime);
            const isShort = row.short_squeeze_score >= row.long_squeeze_score;
            const domScore = Math.max(row.short_squeeze_score, row.long_squeeze_score);

            return (
              <button
                key={row.base}
                onClick={() => onSelect(row.base)}
                className={`w-full text-left px-3.5 py-2.5 transition cursor-pointer ${
                  active
                    ? "bg-white/[0.06] border-l-2 border-l-[#00E599]"
                    : "hover:bg-white/[0.03] border-l-2 border-l-transparent"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${badge.dot}`} />
                    <span className="font-semibold text-xs text-white tracking-tight">{row.base}</span>
                    <span className="text-[10px] text-zinc-500 truncate">{badge.label}</span>
                  </div>
                  <span className="font-mono-num text-[11px] font-medium text-zinc-200 shrink-0">
                    {formatPrice(row.price)}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono-num">
                  <span className="text-zinc-500">
                    OI {formatUsd(row.oi_total_usd)}{" "}
                    <span className={row.oi_change_4h_pct >= 0 ? "text-zinc-300" : "text-zinc-500"}>
                      ({formatPct(row.oi_change_4h_pct, 1)})
                    </span>
                  </span>
                  <span className={isShort ? "text-[#00E599]" : "text-[#FF4D6D]"}>
                    {isShort ? "SQ" : "FL"} {domScore.toFixed(0)}
                  </span>
                </div>

                <div className="mt-1.5 h-1 bg-white/[0.05] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isShort ? "bg-[#00E599]/80" : "bg-[#FF4D6D]/80"
                    }`}
                    style={{ width: `${Math.min(100, domScore)}%` }}
                  />
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
