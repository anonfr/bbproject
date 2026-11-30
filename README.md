# SqueezeRadar AI — Multi-Venue Derivatives Microstructure & Short-Squeeze Intelligence Terminal


**SqueezeRadar AI** is a real-time, multi-exchange crypto derivatives microstructure terminal that aggregates live market data across **Binance Futures, Bybit Linear, OKX Perpetual Swaps, and Hyperliquid (on-chain)** — requiring **zero exchange API keys** — to detect trapped leverage, estimate untouched liquidation magnet clusters, validate signal edge via a causal historical event-study backtester, and synthesize actionable trade theses.

---

## Why SqueezeRadar AI Goes Beyond Standard Coinglass Dashboards

| Limitation of Typical Tools | How SqueezeRadar AI Solves It |
| :--- | :--- |
| **Single-exchange or opaque metrics** | Normalizes & weights **4 live venues** (Binance, Bybit, OKX, Hyperliquid) for Open Interest, 8h-normalized Funding, Mark-Index Basis, and Cross-Venue Dispersion. |
| **Black-box liquidation heatmaps** | Explicit **Leverage-Weighted Liquidation Cluster Model** (`10x / 20x / 25x / 50x / 100x`) anchored to historical volume & OI expansion impulses, **with Swept-Liquidity Decay** so already-wiped price levels are automatically down-weighted. |
| **No orderbook context** | Integrates live **L2 Orderbook Depth (±1% / ±2%) & Ask-Vacuum Ratio** to measure whether thin resting ask liquidity above a short liquidation cluster makes an explosive squeeze mechanically likely. |
| **Raw numbers with zero historical proof** | Includes a **Causal 21-Day Event-Study Backtester** that reconstructs historical scores bar-by-bar (no lookahead) on real 1h OI, Funding, and Taker CVD to report **Hit Rate, MFE/MAE, Profit Factor, and Edge vs. Random Baseline**. |
| **Generic LLM prompt wrappers** | Uses a transparent **6-Factor Quant Scoring Engine (0–100)** first, then feeds exact cited metrics + backtest stats into an **AI Microstructure Strategist** (supports Gemini/OpenAI via `.env`, plus an offline **Deterministic Quant Reasoning Engine** fallback so all features work out of the box). |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    LIVE PUBLIC EXCHANGE FEEDS (No Keys)                 │
│  Binance Futures REST+WS  │  Bybit v5 REST+WS  │  OKX v5 REST+WS  │ HL  │
└──────────────┬────────────┴─────────┬──────────┴─────────┬────────┴──┬──┘
               │                      │                    │           │
               ▼                      ▼                    ▼           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                FastAPI Async Aggregator & WebSocket Hub                 │
│  • Symbol & unit normalization (e.g., 1000PEPE / kPEPE / PEPE-SWAP)     │
│  • Multi-venue live liquidation tape ring buffer (!forceOrder/allLiq)   │
└──────────────┬───────────────────────────────────────────┬──────────────┘
               │                                           │
               ▼                                           ▼
┌────────────────────────────────────┐   ┌────────────────────────────────┐
│       Quant Microstructure         │   │   AI Microstructure Strategist │
│  1. Liquidation Cluster + Decay    │   │  • Gemini / OpenAI JSON mode   │
│  2. Orderbook Vacuum & Walls       │──▶│  • Deterministic Quant Engine  │
│  3. 6-Factor Squeeze Scorer (0-100)│   │    fallback (zero API key req) │
│  4. Causal 21d Event Backtester    │   └────────────────┬───────────────┘
└──────────────┬─────────────────────┘                    │
               └───────────────────┬──────────────────────┘
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│          React + TypeScript + Tailwind + TradingView Charts UI          │
│  • 18-Perp Live Squeeze Radar   • Candlestick + Liq Magnet Overlays     │
│  • Cluster Depth Profile        • Cross-Venue Matrix & Live Liq Tape    │
│  • Interactive Event Backtester • AI Trade Thesis & Trap Warnings       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Quantitative Methodology

### 1. Dual-Sided Squeeze Score (`0–100`)
Both **Short Squeeze Score** (upside forced-buyback risk) and **Long Flush Score** (downside liquidation risk) are scored transparently across 6 orthogonal components:
1. **Funding Crowding (`0–26`)**: Normalized 8h OI-weighted funding magnitude + trailing funding Z-score.
2. **OI Buildup Pressure (`0–22`)**: 1h and 4h Open Interest surges occurring while price stalls (trapped leverage accumulating).
3. **Taker / CVD Flow (`0–18`)**: 1h Taker Buy/Sell Ratio & 4h Cumulative Volume Delta slope detecting passive absorption.
4. **Cluster Proximity Fuel (`0–16`)**: Distance and dollar density of nearest untouched liquidation cluster relative to 4h ATR.
5. **Orderbook Vacuum (`0–10`)**: `Bid Depth (1%) / Ask Depth (1%)` ratio showing asymmetric liquidity thinness.
6. **Cross-Venue & Whale Divergence (`0–8`)**: Funding dispersion in bps across venues + Binance Top Trader vs. Global Retail L/S divergence.

### 2. Liquidation Cluster & Swept-Decay Estimator
* Anchors entry pockets across recent bars weighted by relative volume, OI-expansion impulse, and directional taker skew.
* Projects liquidation prices across `10x, 20x, 25x, 50x, 100x` tiers ($m_{\text{maint}} = 0.4\%$).
* **Swept-Decay Filter**: Performs an $O(N)$ forward scan of subsequent bars' highs/lows—if price has already wicked through a projected liquidation level, its weight decays by 90% so the terminal highlights **fresh, untouched liquidity magnets**.

### 3. Derivatives Regime Classification
Each asset is classified into one of 7 states:
`TRAPPED_SHORTS`, `SHORT_COVER_RALLY`, `CROWDED_LONGS`, `LONG_FLUSH`, `ORGANIC_UPTREND`, `ORGANIC_DOWNTREND`, or `BALANCED_CHOP`.

---

## Tech Stack

* **Backend:** Python 3.11+, FastAPI, Uvicorn, `httpx`, `websockets`, `numpy`, `pandas`, Pydantic v2
* **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, TradingView `lightweight-charts` v5, Lucide Icons
* **Testing:** `pytest`, `pytest-asyncio`

---

## Quick Start

### Prerequisites
* Python `3.11+` (`uv` or `pip`)
* Node.js `20+` and `npm`

### 1. Backend Setup
```bash
cd backend
uv venv --python 3.11
uv pip install -e ".[dev]"

# Optional: configure Gemini or OpenAI key for LLM-powered thesis generation
# (Works out of the box without any keys via the built-in Quant Reasoning Engine)
cp .env.example .env

.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

### One-Command Launch (macOS / Linux)
```bash
chmod +x scripts/dev.sh
./scripts/dev.sh
```

---

## Running Tests & Verification

```bash
# Backend unit & API tests
cd backend && .venv/bin/pytest -v

# Frontend TypeScript check & production build
cd frontend && npm run build
```

---

## Key API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health, tracked asset count, buffered live liquidations |
| `GET` | `/api/scanner` | Ranked 18-coin multi-venue squeeze radar (`?refresh=true` forces immediate poll) |
| `GET` | `/api/asset/{base}` | Deep microstructure snapshot, 56-bin clusters, L2 orderbook walls, candles (`?interval=15m\|1h\|4h`) |
| `GET` | `/api/backtest/{base}` | Causal 21-day historical event study (`?direction=SHORT_SQUEEZE\|LONG_SQUEEZE&threshold=40`) |
| `POST` | `/api/analyze/{base}` | Synthesize structured AI Microstructure Trade Thesis |
| `GET` | `/api/liquidations` | Buffered real-time liquidations from Binance, Bybit & OKX |
| `WS` | `/api/ws/live` | Live streaming WebSocket pushing scanner refreshes and sub-second liquidation events |
