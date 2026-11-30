import { AlertTriangle, BrainCircuit, Crosshair, Sparkles, Target } from "lucide-react";
import type { AiStrategistThesis } from "../types/market";

interface AiStrategistPanelProps {
  thesis: AiStrategistThesis | null;
  loading: boolean;
  onRunAnalysis: () => void;
}

export function AiStrategistPanel({ thesis, loading, onRunAnalysis }: AiStrategistPanelProps) {
  return (
    <div className="framer-card rounded-2xl p-5 flex flex-col gap-4 h-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-violet-500/10 border border-violet-400/25 flex items-center justify-center">
            <BrainCircuit className="w-4 h-4 text-violet-300" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-white">AI Microstructure Strategist</h3>
            <p className="text-[11px] text-zinc-500">
              Grounded in live 4-venue positioning &amp; 21d edge
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {thesis && (
            <span className="text-[10px] font-mono-num px-2.5 py-1 rounded-full framer-pill text-zinc-400">
              {thesis.engine_mode.replaceAll("_", " ")}
            </span>
          )}
          <button
            onClick={onRunAnalysis}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 disabled:opacity-50 text-xs font-medium text-violet-100 transition cursor-pointer"
          >
            <Sparkles className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Synthesizing..." : "Refresh Thesis"}
          </button>
        </div>
      </div>

      {!thesis ? (
        <div className="py-10 text-center text-xs text-zinc-500">
          {loading ? "Synthesizing microstructure thesis..." : "Click Refresh Thesis to analyze."}
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="framer-well rounded-xl p-4 flex items-start justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-white">{thesis.headline}</div>
              <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                {thesis.regime_diagnosis}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-semibold border shrink-0 ${
                thesis.bias === "SHORT_SQUEEZE"
                  ? "bg-[#00E599]/10 text-[#00E599] border-[#00E599]/25"
                  : thesis.bias === "LONG_SQUEEZE"
                    ? "bg-[#FF4D6D]/10 text-[#FF4D6D] border-[#FF4D6D]/25"
                    : "framer-pill text-zinc-300"
              }`}
            >
              {thesis.confidence}% CONF
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="framer-well rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-zinc-200 font-medium">
                <Crosshair className="w-3.5 h-3.5 text-[#00E599]" /> Trigger &amp; Invalidation
              </div>
              <p className="text-zinc-400 leading-relaxed text-[11px]">
                <strong className="text-zinc-200 font-medium">Trigger: </strong>
                {thesis.trigger_zone}
              </p>
              <p className="text-zinc-400 leading-relaxed text-[11px]">
                <strong className="text-[#FF4D6D] font-medium">Invalidation: </strong>
                {thesis.invalidation_level}
              </p>
            </div>

            <div className="framer-well rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-zinc-200 font-medium">
                <Target className="w-3.5 h-3.5 text-violet-300" /> Magnet Targets
              </div>
              <ul className="space-y-1 font-mono-num text-[11px] text-zinc-300">
                {thesis.magnet_targets.map((m, i) => (
                  <li key={i} className="truncate">
                    • {m}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="framer-well rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-amber-300 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" /> Trap Warnings
              </div>
              <ul className="space-y-1 text-zinc-400 text-[11px]">
                {thesis.trap_warnings.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            </div>

            <div className="framer-well rounded-xl p-3.5 space-y-1.5">
              <div className="text-zinc-200 font-medium">Execution Playbook</div>
              <ul className="space-y-1 text-zinc-400 text-[11px]">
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
                className="px-2.5 py-1 rounded-full framer-pill text-[10px] font-mono-num"
              >
                <span className="text-zinc-500">{k} </span>
                <span className="text-zinc-200">{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
