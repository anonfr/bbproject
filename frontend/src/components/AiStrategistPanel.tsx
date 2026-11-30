import { AlertTriangle, BrainCircuit, Crosshair, Sparkles, Target } from "lucide-react";
import type { AiStrategistThesis } from "../types/market";

interface AiStrategistPanelProps {
  thesis: AiStrategistThesis | null;
  loading: boolean;
  onRunAnalysis: () => void;
}

export function AiStrategistPanel({ thesis, loading, onRunAnalysis }: AiStrategistPanelProps) {
  return (
    <div className="bg-[#0b0f17] border border-slate-800/80 rounded-xl p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-violet-500/15 border border-violet-500/40 flex items-center justify-center">
            <BrainCircuit className="w-4 h-4 text-violet-300" />
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              AI Microstructure Strategist
            </h3>
            <p className="text-[10px] text-slate-500">
              Synthesizes 4-venue funding, liquidation magnets, orderbook vacuum &amp; 21d edge
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {thesis && (
            <span className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
              Engine: {thesis.engine_mode.replaceAll("_", " ")}
            </span>
          )}
          <button
            onClick={onRunAnalysis}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Sparkles className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Synthesizing..." : "Refresh AI Thesis"}
          </button>
        </div>
      </div>

      {!thesis ? (
        <div className="py-10 text-center text-xs text-slate-500">
          {loading ? "Generating grounded microstructure thesis..." : "Click Refresh AI Thesis to inspect trade setup."}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/80 border border-slate-800 rounded-lg p-3">
            <div>
              <div className="text-sm font-bold text-white">{thesis.headline}</div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{thesis.regime_diagnosis}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2.5 py-1 rounded-md text-xs font-mono-num font-bold border ${
                  thesis.bias === "SHORT_SQUEEZE"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                    : thesis.bias === "LONG_SQUEEZE"
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                      : "bg-slate-800 text-slate-300 border-slate-700"
                }`}
              >
                CONF {thesis.confidence}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                <Crosshair className="w-3.5 h-3.5" /> Trigger &amp; Invalidation
              </div>
              <p className="text-slate-300 leading-relaxed">
                <span className="text-slate-400 font-medium">Trigger: </span>
                {thesis.trigger_zone}
              </p>
              <p className="text-rose-200/90 leading-relaxed">
                <span className="text-rose-400 font-medium">Invalidation: </span>
                {thesis.invalidation_level}
              </p>
            </div>

            <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-cyan-300 font-semibold">
                <Target className="w-3.5 h-3.5" /> Liquidation Magnet Targets
              </div>
              <ul className="space-y-1 font-mono-num text-[11px] text-slate-200">
                {thesis.magnet_targets.map((m, i) => (
                  <li key={i} className="truncate">
                    • {m}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-amber-500/5 border border-amber-500/25 rounded-lg p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" /> Trap &amp; Fakeout Warnings
              </div>
              <ul className="space-y-1 text-slate-300 text-[11px]">
                {thesis.trap_warnings.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            </div>

            <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-3 space-y-1">
              <div className="text-slate-200 font-semibold">Execution Playbook</div>
              <ul className="space-y-1 text-slate-300 text-[11px]">
                {thesis.execution_playbook.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {Object.entries(thesis.cited_metrics).map(([k, v]) => (
              <div
                key={k}
                className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-[10px] font-mono-num"
              >
                <span className="text-slate-500">{k}: </span>
                <span className="text-slate-200 font-medium">{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
