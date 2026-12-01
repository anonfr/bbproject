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

  const cleanQuery = query
    .trim()
    .toUpperCase()
    .replace(/(\/USDT|-USDT-SWAP|-USDT|USDT|PERP|\/)/g, "");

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
    <aside className="panel flex flex-col overflow-hidden h-full">
      <div className="p-3 hairline-b space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[var(--text-primary)]">
            Markets <span className="text-[var(--text-muted)] font-mono-num ml-1">{rows.length}</span>
          </h2>
          <span className="text-[10px] text-[var(--text-muted)]">Squeeze Rank</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (cleanQuery) onSelect(cleanQuery);
          }}
          className="relative"
        >
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter or type perp..."
            className="w-full panel-subtle rounded-md pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
          />
        </form>

        {cleanQuery && !exactMatchExists && (
          <button
            onClick={() => onSelect(cleanQuery)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md panel-subtle hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] transition cursor-pointer"
          >
            <span>Inspect {cleanQuery}USDT</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-md panel-subtle text-[10px]">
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
              className={`py-1 rounded font-medium transition cursor-pointer ${
                sortMode === mode
                  ? "bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto hairline-divide">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">
            {rows.length === 0
              ? "Loading derivatives feed..."
              : `Press Enter to load ${cleanQuery}USDT`}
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
                className={`w-full text-left px-3 py-2.5 transition cursor-pointer ${
                  active ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-subtle)]"
                }`}
                style={{
                  borderLeft: active ? "2px solid var(--text-primary)" : "2px solid transparent",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-xs text-[var(--text-primary)]">
                      {row.base}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] truncate">
                      {badge.label}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] font-medium text-[var(--text-primary)] shrink-0">
                    {formatPrice(row.price)}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num">
                  <span className="text-[var(--text-muted)]">
                    OI {formatUsd(row.oi_total_usd)} ({formatPct(row.oi_change_4h_pct, 1)})
                  </span>
                  <span
                    className="font-semibold"
                    style={{ color: isShort ? "var(--bull)" : "var(--bear)" }}
                  >
                    {isShort ? "SQ" : "FL"} {domScore.toFixed(0)}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
