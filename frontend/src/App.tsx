import { useCallback, useEffect, useState } from "react";
import { AiStrategistPanel } from "./components/AiStrategistPanel";
import { CrossVenueMatrix } from "./components/CrossVenueMatrix";
import { EventBacktestCard } from "./components/EventBacktestCard";
import { LiquidationHeatmapPanel } from "./components/LiquidationHeatmapPanel";
import { LiveLiqTape } from "./components/LiveLiqTape";
import { PriceClusterChart, type ChartInterval } from "./components/PriceClusterChart";
import { ScoreBreakdownCard } from "./components/ScoreBreakdownCard";
import { SqueezeScanner } from "./components/SqueezeScanner";
import { TopNav, type ThemeMode, type WorkspaceTab } from "./components/TopNav";
import { useLiveStream } from "./hooks/useLiveStream";
import type { AiStrategistThesis, AssetDetailResponse, EventBacktestResult } from "./types/market";

export default function App() {
  const { scanner, liquidations, wsConnected, refreshScanner } = useLiveStream();
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("sr_theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [selectedBase, setSelectedBase] = useState<string>("BTC");
  const [interval, setInterval] = useState<ChartInterval>("1h");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("terminal");
  const [chartExpanded, setChartExpanded] = useState(false);
  const [detail, setDetail] = useState<AssetDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [btDir, setBtDir] = useState<"SHORT_SQUEEZE" | "LONG_SQUEEZE">("SHORT_SQUEEZE");
  const [btThreshold, setBtThreshold] = useState<number>(40);
  const [backtest, setBacktest] = useState<EventBacktestResult | null>(null);
  const [btLoading, setBtLoading] = useState(false);

  const [thesis, setThesis] = useState<AiStrategistThesis | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("sr_theme", theme);
  }, [theme]);

  const [didAutoSelect, setDidAutoSelect] = useState(false);
  useEffect(() => {
    if (!didAutoSelect && scanner.length > 0) {
      setDidAutoSelect(true);
      const top = scanner[0];
      setSelectedBase(top.base);
      setBtDir(top.long_squeeze_score > top.short_squeeze_score ? "LONG_SQUEEZE" : "SHORT_SQUEEZE");
    }
  }, [scanner, didAutoSelect]);

  useEffect(() => {
    let cancelled = false;
    const loadDetail = async () => {
      setDetailLoading(true);
      try {
        const res = await fetch(`/api/asset/${selectedBase}?interval=${interval}`);
        if (res.ok && !cancelled) {
          const data: AssetDetailResponse = await res.json();
          setDetail(data);
        }
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    };
    loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedBase, interval]);

  useEffect(() => {
    let cancelled = false;
    const loadBt = async () => {
      setBtLoading(true);
      try {
        const res = await fetch(
          `/api/backtest/${selectedBase}?direction=${btDir}&threshold=${btThreshold}&lookback_days=21`
        );
        if (res.ok && !cancelled) {
          setBacktest(await res.json());
        }
      } finally {
        if (!cancelled) setBtLoading(false);
      }
    };
    loadBt();
    return () => {
      cancelled = true;
    };
  }, [selectedBase, btDir, btThreshold]);

  const runAiAnalysis = useCallback(async (base: string) => {
    setAiLoading(true);
    try {
      const res = await fetch(`/api/analyze/${base}`, { method: "POST" });
      if (res.ok) {
        setThesis(await res.json());
      }
    } finally {
      setAiLoading(false);
    }
  }, []);

  useEffect(() => {
    runAiAnalysis(selectedBase);
  }, [selectedBase, runAiAnalysis]);

  const handleSelectBase = (base: string) => {
    setSelectedBase(base);
    const match = scanner.find((r) => r.base === base);
    if (match) {
      setBtDir(match.long_squeeze_score > match.short_squeeze_score ? "LONG_SQUEEZE" : "SHORT_SQUEEZE");
    }
  };

  const handleForceRefresh = async () => {
    setRefreshing(true);
    await refreshScanner();
    setRefreshing(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav
        scanner={scanner}
        liquidations={liquidations}
        wsConnected={wsConnected}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        onSelectBase={handleSelectBase}
        onRefresh={handleForceRefresh}
        refreshing={refreshing}
      />

      <main className="flex-1 p-3 lg:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3.5 max-w-[1920px] w-full mx-auto">
        <div className="lg:col-span-3 xl:col-span-2 lg:h-[calc(100vh-76px)] lg:sticky lg:top-[62px]">
          <SqueezeScanner rows={scanner} selectedBase={selectedBase} onSelect={handleSelectBase} />
        </div>

        <div className="lg:col-span-9 xl:col-span-10 space-y-3.5">
          {detail ? (
            <>
              <ScoreBreakdownCard detail={detail} />

              <div className="flex md:hidden items-center p-1 panel text-xs">
                {(
                  [
                    ["terminal", "Chart & Ladder"],
                    ["intelligence", "AI & Backtest"],
                    ["orderflow", "Venues & Tape"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setActiveTab(id)}
                    className={`flex-1 py-1.5 rounded font-medium transition cursor-pointer ${
                      activeTab === id
                        ? "bg-[var(--bg-hover)] text-[var(--text-primary)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {activeTab === "terminal" && (
                <>
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
                    <div className={chartExpanded ? "xl:col-span-12" : "xl:col-span-8 2xl:col-span-9"}>
                      <PriceClusterChart
                        symbol={detail.symbol}
                        interval={interval}
                        onIntervalChange={setInterval}
                        candles={detail.candles}
                        clusters={detail.clusters}
                        theme={theme}
                        loading={detailLoading}
                        expanded={chartExpanded}
                        onToggleExpand={() => setChartExpanded((v) => !v)}
                      />
                    </div>
                    <div className={chartExpanded ? "xl:col-span-12" : "xl:col-span-4 2xl:col-span-3"}>
                      <LiquidationHeatmapPanel
                        currentPrice={detail.features.price}
                        interval={interval}
                        clusters={detail.clusters}
                        orderbook={detail.orderbook}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
                    <div className="xl:col-span-6">
                      <AiStrategistPanel
                        thesis={thesis}
                        loading={aiLoading}
                        onRunAnalysis={() => runAiAnalysis(selectedBase)}
                      />
                    </div>
                    <div className="xl:col-span-6">
                      <EventBacktestCard
                        backtest={backtest}
                        loading={btLoading}
                        direction={btDir}
                        threshold={btThreshold}
                        onDirectionChange={setBtDir}
                        onThresholdChange={setBtThreshold}
                      />
                    </div>
                  </div>
                </>
              )}

              {activeTab === "intelligence" && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
                  <div className="xl:col-span-6">
                    <AiStrategistPanel
                      thesis={thesis}
                      loading={aiLoading}
                      onRunAnalysis={() => runAiAnalysis(selectedBase)}
                    />
                  </div>
                  <div className="xl:col-span-6">
                    <EventBacktestCard
                      backtest={backtest}
                      loading={btLoading}
                      direction={btDir}
                      threshold={btThreshold}
                      onDirectionChange={setBtDir}
                      onThresholdChange={setBtThreshold}
                    />
                  </div>
                </div>
              )}

              {(activeTab === "orderflow" || activeTab === "terminal") && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
                  <div className="xl:col-span-7">
                    <CrossVenueMatrix
                      venues={detail.venues}
                      dispersionBps={detail.features.funding_dispersion_bps}
                      avgBasisBps={detail.features.avg_basis_bps}
                    />
                  </div>
                  <div className="xl:col-span-5">
                    <LiveLiqTape
                      events={liquidations}
                      selectedBase={selectedBase}
                      onSelectBase={handleSelectBase}
                    />
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="panel p-14 text-center text-sm text-[var(--text-muted)]">
              {detailLoading
                ? `Loading 4-venue microstructure for ${selectedBase}...`
                : "Initializing SqueezeRadar..."}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
