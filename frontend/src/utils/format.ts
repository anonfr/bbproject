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

export function regimeBadge(regime: DerivativesRegime): { label: string; cls: string } {
  switch (regime) {
    case "TRAPPED_SHORTS":
      return { label: "TRAPPED SHORTS", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40" };
    case "SHORT_COVER_RALLY":
      return { label: "SHORT COVERING", cls: "bg-teal-500/15 text-teal-300 border-teal-500/40" };
    case "CROWDED_LONGS":
      return { label: "CROWDED LONGS", cls: "bg-rose-500/15 text-rose-300 border-rose-500/40" };
    case "LONG_FLUSH":
      return { label: "LONG FLUSH", cls: "bg-amber-500/15 text-amber-300 border-amber-500/40" };
    case "ORGANIC_UPTREND":
      return { label: "ORGANIC UP", cls: "bg-sky-500/15 text-sky-300 border-sky-500/40" };
    case "ORGANIC_DOWNTREND":
      return { label: "ORGANIC DOWN", cls: "bg-orange-500/15 text-orange-300 border-orange-500/40" };
    default:
      return { label: "BALANCED", cls: "bg-slate-700/40 text-slate-300 border-slate-600/50" };
  }
}
