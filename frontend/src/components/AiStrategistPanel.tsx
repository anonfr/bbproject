import { RefreshCw } from "lucide-react";
import type { AiStrategistThesis } from "../types/market";

interface AiStrategistPanelProps {
  thesis: AiStrategistThesis | null;
  loading: boolean;
  onRunAnalysis: () => void;
}

export function AiStrategistPanel({ thesis, loading, onRunAnalysis }: AiStrategistPanelProps) {
  return (
    <div className="panel p-5 flex flex-col gap-4 h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 hairline-b pb-3">
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            AI Microstructure Strategist
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Quant thesis grounded in 4-venue metrics &amp; 20d edge
          </p>
        </div>

        <div className="flex items-center gap-2">
          {thesis && (
            <span className="text-[10px] font-mono-num text-[var(--text-muted)]">
              {thesis.engine_mode.replaceAll("_", " ")}
            </span>
          )}
          <button
            onClick={onRunAnalysis}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--text-primary)] text-[var(--bg-panel)] hover:opacity-90 disabled:opacity-50 text-xs font-medium transition cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Analyzing..." : "Refresh Thesis"}
          </button>
        </div>
      </div>

      {!thesis ? (
        <div className="py-10 text-center text-xs text-[var(--text-muted)]">
          {loading ? "Synthesizing microstructure thesis..." : "Click Refresh Thesis to analyze."}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-[var(--text-primary)]">{thesis.headline}</div>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                {thesis.regime_diagnosis}
              </p>
            </div>
            <span
              className="px-2 py-0.5 rounded text-[11px] font-mono-num font-semibold shrink-0"
              style={{
                backgroundColor:
                  thesis.bias === "SHORT_SQUEEZE"
                    ? "var(--bull-soft)"
                    : thesis.bias === "LONG_SQUEEZE"
                      ? "var(--bear-soft)"
                      : "var(--bg-subtle)",
                color:
                  thesis.bias === "SHORT_SQUEEZE"
                    ? "var(--bull)"
                    : thesis.bias === "LONG_SQUEEZE"
                      ? "var(--bear)"
                      : "var(--text-secondary)",
              }}
            >
              {thesis.confidence}% CONF
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 hairline-t text-xs">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Trigger &amp; Invalidation
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed text-[11px]">
                <strong className="text-[var(--text-primary)] font-medium">Trigger: </strong>
                {thesis.trigger_zone}
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed text-[11px]">
                <strong style={{ color: "var(--bear)" }} className="font-medium">Invalidation: </strong>
                {thesis.invalidation_level}
              </p>
            </div>

            <div className="space-y-2 md:border-l md:border-[var(--border-hairline)] md:pl-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Magnet Targets
              </div>
              <ul className="space-y-1 font-mono-num text-[11px] text-[var(--text-primary)]">
                {thesis.magnet_targets.map((m, i) => (
                  <li key={i} className="truncate" title={m}>
                    • {m}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 hairline-t text-xs">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Trap Warnings
              </div>
              <ul className="space-y-1 text-[var(--text-secondary)] text-[11px]">
                {thesis.trap_warnings.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5 md:border-l md:border-[var(--border-hairline)] md:pl-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Execution Playbook
              </div>
              <ul className="space-y-1 text-[var(--text-secondary)] text-[11px]">
                {thesis.execution_playbook.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-3 hairline-t text-[10px] font-mono-num text-[var(--text-muted)]">
            {Object.entries(thesis.cited_metrics).map(([k, v]) => (
              <span key={k}>
                {k}: <strong className="text-[var(--text-primary)] font-medium">{v}</strong>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
