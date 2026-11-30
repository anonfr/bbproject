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
    <div className="bg-[#0b0f17] border border-slate-800/80 rounded-xl p-3.5 flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Live Multi-Exchange Liquidation Tape
          </h3>
        </div>
        <span className="text-[10px] font-mono-num text-slate-500">BN · BB · OKX WS</span>
      </div>

      <div className="flex-1 max-h-[260px] overflow-y-auto space-y-1 pr-1">
        {events.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Listening to Binance, Bybit &amp; OKX liquidation WebSockets...
            <br />
            <span className="text-[10px] text-slate-600">
              Events appear instantly as forced orders trigger across exchanges
            </span>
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
                className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] font-mono-num flex items-center justify-between gap-2 transition cursor-pointer ${
                  ev.base === selectedBase
                    ? "bg-slate-800/90 border-slate-700"
                    : "bg-slate-900/50 border-slate-800/60 hover:bg-slate-800/50"
                } ${ev.is_whale ? "ring-1 ring-amber-400/50" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                      isShortLiq
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {isShortLiq ? "SHORT REKT" : "LONG REKT"}
                  </span>
                  <span className="font-bold text-slate-100">{ev.base}</span>
                  <span className="text-[10px] uppercase text-slate-500">{ev.venue}</span>
                  {ev.is_whale && <Flame className="w-3 h-3 text-amber-400" />}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-400">{formatPrice(ev.price)}</span>
                  <span
                    className={`font-semibold ${
                      isShortLiq ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {formatUsd(ev.notional_usd)}
                  </span>
                  <span className="text-[10px] text-slate-600">{t}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
