import { Flame } from "lucide-react";
import type { LiveLiquidationEvent } from "../types/market";
import { formatPrice, formatUsd } from "../utils/format";

interface LiveLiqTapeProps {
  events: LiveLiquidationEvent[];
  selectedBase: string;
  onSelectBase: (base: string) => void;
}

export function LiveLiqTape({ events, selectedBase, onSelectBase }: LiveLiqTapeProps) {
  return (
    <div className="panel p-5 flex flex-col h-full">
      <div className="flex items-center justify-between hairline-b pb-3 mb-2">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full animate-pulse" style={{ backgroundColor: "var(--bull)" }} />
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Live Liquidation Tape
          </h3>
        </div>
        <span className="text-[10px] font-mono-num text-[var(--text-muted)]">BN · BB · OKX</span>
      </div>

      <div className="flex-1 max-h-[240px] overflow-y-auto hairline-divide pr-1">
        {events.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)]">
            Listening to Binance, Bybit &amp; OKX WebSockets...
          </div>
        ) : (
          events.slice(0, 40).map((ev) => {
            const isShortLiq = ev.side === "SHORT_LIQ";
            const t = new Date(ev.timestamp_ms).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });
            return (
              <button
                key={ev.id}
                onClick={() => onSelectBase(ev.base)}
                className={`w-full text-left px-2 py-2 text-[11px] font-mono-num flex items-center justify-between gap-2 transition cursor-pointer ${
                  ev.base === selectedBase ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-semibold"
                    style={{
                      backgroundColor: isShortLiq ? "var(--bull-soft)" : "var(--bear-soft)",
                      color: isShortLiq ? "var(--bull)" : "var(--bear)",
                    }}
                  >
                    {isShortLiq ? "SHORT" : "LONG"}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">{ev.base}</span>
                  <span className="text-[10px] uppercase text-[var(--text-muted)]">{ev.venue}</span>
                  {ev.is_whale && <Flame className="w-3 h-3 text-amber-500" />}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[var(--text-secondary)]">{formatPrice(ev.price)}</span>
                  <span
                    className="font-semibold"
                    style={{ color: isShortLiq ? "var(--bull)" : "var(--bear)" }}
                  >
                    {formatUsd(ev.notional_usd)}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">{t}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
