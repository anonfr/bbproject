"""FastAPI route tests with deterministic aggregator fixture."""

from collections import deque
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes import router
from app.models.schemas import (
    CandleBar,
    DerivativesRegime,
    EventBacktestResult,
    LiveLiquidationEvent,
    ScannerRow,
    VenueSnapshot,
)
from app.services.quant.features import extract_quant_features, summarize_orderbook
from app.services.quant.liquidation import estimate_liquidation_clusters
from app.services.quant.scorer import compute_squeeze_scores


class _FakeAggregator:
    def __init__(self) -> None:
        self.last_refresh_ts = 1796077000
        self.ws_subscribers = set()
        self.liq_buffer = deque(
            [
                LiveLiquidationEvent(
                    id="bn-1",
                    venue="binance",
                    symbol="BTCUSDT",
                    base="BTC",
                    side="SHORT_LIQ",
                    price=60250.0,
                    qty=2.5,
                    notional_usd=150625.0,
                    timestamp_ms=1796077000000,
                    is_whale=True,
                )
            ],
            maxlen=50,
        )
        self.scanner_rows = [
            ScannerRow(
                base="BTC",
                symbol="BTCUSDT",
                price=60000.0,
                price_change_24h_pct=1.8,
                oi_total_usd=12_000_000_000.0,
                oi_change_4h_pct=4.5,
                weighted_funding_8h_pct=-0.018,
                funding_zscore=-1.5,
                short_squeeze_score=74.2,
                long_squeeze_score=18.5,
                dominant_bias="SHORT_SQUEEZE",
                regime=DerivativesRegime.TRAPPED_SHORTS,
                nearest_magnet_pct=2.4,
                nearest_magnet_usd=85_000_000.0,
                venues_online=4,
                updated_at=1796077000,
            )
        ]

    async def refresh_scanner(self):
        return self.scanner_rows

    async def get_asset_detail(self, base: str, interval: str = "15m"):
        from app.models.schemas import AssetDetailResponse

        candles = [
            CandleBar(
                time=1796000000 + i * 900,
                open=59800.0,
                high=60200.0,
                low=59700.0,
                close=60000.0,
                volume=50_000_000.0,
                taker_buy_volume=30_000_000.0,
                cvd_delta=10_000_000.0,
            )
            for i in range(60)
        ]
        venues = [
            VenueSnapshot(
                venue="binance",
                symbol="BTCUSDT",
                mark_price=60000.0,
                index_price=60020.0,
                funding_rate_8h_pct=-0.018,
                open_interest_usd=6_000_000_000.0,
                volume_24h_usd=15_000_000_000.0,
                basis_bps=-3.3,
            )
        ]
        clusters = estimate_liquidation_clusters(candles, 60000.0, 6_000_000_000.0)
        ob = summarize_orderbook({"bids": [[59700.0, 100.0]], "asks": [[60300.0, 30.0]]}, 60000.0)
        feats = extract_quant_features(venues, candles, [], [], {}, clusters)
        s_score, l_score, bs, bl = compute_squeeze_scores(feats, ob)
        return AssetDetailResponse(
            base=base.upper(),
            symbol=f"{base.upper()}USDT",
            updated_at=1796077000,
            short_squeeze_score=s_score,
            long_squeeze_score=l_score,
            dominant_bias="SHORT_SQUEEZE",
            breakdown_short=bs,
            breakdown_long=bl,
            features=feats,
            venues=venues,
            orderbook=ob,
            clusters=clusters,
            candles=candles,
            oi_history=[],
            funding_history=[],
            recent_liquidations=list(self.liq_buffer),
        )

    async def run_backtest(self, base: str, direction: str = "SHORT_SQUEEZE", score_threshold: float = 42.0, lookback_days: int = 21):
        return EventBacktestResult(
            symbol=f"{base.upper()}USDT",
            lookback_days=lookback_days,
            score_threshold=score_threshold,
            direction="SHORT_SQUEEZE",
            total_signals=12,
            hit_rate_4h_pct=66.7,
            hit_rate_12h_pct=75.0,
            avg_return_4h_pct=1.4,
            avg_return_12h_pct=2.9,
            avg_mfe_12h_pct=4.1,
            avg_mae_12h_pct=-1.1,
            profit_factor=2.8,
            baseline_win_rate_pct=51.0,
            edge_over_baseline_pct=24.0,
            samples=[],
        )


def _client() -> TestClient:
    app = FastAPI()
    app.include_router(router)
    app.state.aggregator = _FakeAggregator()
    return TestClient(app)


def test_health_and_scanner():
    client = _client()
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["assets_tracked"] == 1

    sc = client.get("/api/scanner")
    assert sc.status_code == 200
    assert sc.json()[0]["base"] == "BTC"


def test_asset_detail_backtest_and_ai_analyze():
    client = _client()
    d = client.get("/api/asset/BTC")
    assert d.status_code == 200
    assert d.json()["symbol"] == "BTCUSDT"

    bt = client.get("/api/backtest/BTC")
    assert bt.status_code == 200
    assert bt.json()["edge_over_baseline_pct"] == 24.0

    ai = client.post("/api/analyze/BTC")
    assert ai.status_code == 200
    assert ai.json()["engine_mode"] == "quant_reasoning_engine"
    assert ai.json()["confidence"] > 0
