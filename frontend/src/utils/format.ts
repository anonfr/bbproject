import type { DerivativesRegime } from "../types/market";

export function formatPrice(px: number | null | undefined): string {
  if (px === null || px === undefined || Number.isNaN(px)) return "—";
  if (px === 0) return "$0.00";
  if (px < 0.0001) return `$${px.toFixed(8)}`;
  if (px < 0.1) return `$${px.toFixed(5)}`;
  if (px < 10) return `$${px.toFixed(4)}`;
  if (px < 1000) return `$${px.toFixed(2)}`;
  return `$${px.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatUsd(usd: number | null | undefined): string {
  if (usd === null || usd === undefined || Number.isNaN(usd)) return "—";
  const abs = Math.abs(usd);
  const sign = usd < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function formatPct(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return `${val > 0 ? "+" : ""}${val.toFixed(digits)}%`;
}

export function regimeBadge(regime: DerivativesRegime): { label: string; cls: string; dot: string } {
  switch (regime) {
    case "TRAPPED_SHORTS":
      return {
        label: "Trapped Shorts",
        cls: "bg-[#00E599]/10 text-[#00E599] border-[#00E599]/25",
        dot: "bg-[#00E599]",
      };
    case "SHORT_COVER_RALLY":
      return {
        label: "Short Covering",
        cls: "bg-teal-400/10 text-teal-300 border-teal-400/25",
        dot: "bg-teal-300",
      };
    case "CROWDED_LONGS":
      return {
        label: "Crowded Longs",
        cls: "bg-[#FF4D6D]/10 text-[#FF4D6D] border-[#FF4D6D]/25",
        dot: "bg-[#FF4D6D]",
      };
    case "LONG_FLUSH":
      return {
        label: "Long Flush",
        cls: "bg-amber-400/10 text-amber-300 border-amber-400/25",
        dot: "bg-amber-300",
      };
    case "ORGANIC_UPTREND":
      return {
        label: "Organic Up",
        cls: "bg-sky-400/10 text-sky-300 border-sky-400/25",
        dot: "bg-sky-300",
      };
    case "ORGANIC_DOWNTREND":
      return {
        label: "Organic Down",
        cls: "bg-orange-400/10 text-orange-300 border-orange-400/25",
        dot: "bg-orange-300",
      };
    default:
      return {
        label: "Balanced",
        cls: "bg-white/[0.04] text-zinc-400 border-white/[0.08]",
        dot: "bg-zinc-500",
      };
  }
}
