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
    <div className="framer-card rounded-2xl p-5 flex flex-col h-full">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#00E599] animate-pulse" />
          <h3 className="text-xs font-semibold text-white">Live Liquidation Tape</h3>
        </div>
        <span className="text-[10px] font-mono-num text-zinc-500">BN · BB · OKX</span>
      </div>

      <div className="flex-1 max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
        {events.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500">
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
                className={`w-full text-left px-3 py-2 rounded-xl text-[11px] font-mono-num flex items-center justify-between gap-2 transition cursor-pointer ${
                  ev.base === selectedBase
                    ? "bg-white/[0.07] border border-white/[0.12]"
                    : "framer-well hover:bg-white/[0.04]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                      isShortLiq
                        ? "bg-[#00E599]/15 text-[#00E599]"
                        : "bg-[#FF4D6D]/15 text-[#FF4D6D]"
                    }`}
                  >
                    {isShortLiq ? "SHORT" : "LONG"}
                  </span>
                  <span className="font-semibold text-white">{ev.base}</span>
                  <span className="text-[10px] uppercase text-zinc-500">{ev.venue}</span>
                  {ev.is_whale && <Flame className="w-3 h-3 text-amber-400" />}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-zinc-400">{formatPrice(ev.price)}</span>
                  <span className={`font-semibold ${isShortLiq ? "text-[#00E599]" : "text-[#FF4D6D]"}`}>
                    {formatUsd(ev.notional_usd)}
                  </span>
                  <span className="text-[10px] text-zinc-600">{t}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
