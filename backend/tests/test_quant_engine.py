"""Unit tests for Liquidation Cluster Estimator, Regime Classifier, Squeeze Scorer, and Event Backtester."""

from app.models.schemas import CandleBar, DerivativesRegime, VenueSnapshot
from app.services.quant.backtester import run_squeeze_event_backtest
from app.services.quant.features import extract_quant_features, summarize_orderbook
from app.services.quant.liquidation import estimate_liquidation_clusters
from app.services.quant.scorer import compute_squeeze_scores


def _make_candles(n: int = 120, start_price: float = 60000.0, trend: float = 0.0) -> list[CandleBar]:
    bars: list[CandleBar] = []
    px = start_price
    base_ts = 1700000000
    for i in range(n):
        px = px * (1.0 + trend + (0.002 if i % 2 == 0 else -0.0018))
        bars.append(
            CandleBar(
                time=base_ts + i * 900,
                open=px * 0.999,
                high=px * 1.003,
                low=px * 0.997,
                close=px,
                volume=10_000_000.0,
                taker_buy_volume=6_200_000.0,
                cvd_delta=2_400_000.0,
            )
        )
    return bars


def test_liquidation_clusters_respect_sides_and_swept_decay():
    candles = _make_candles(140, start_price=60000.0, trend=0.0)
    price = candles[-1].close
    clusters = estimate_liquidation_clusters(candles, current_price=price, total_oi_usd=5_000_000_000.0)
    assert len(clusters) > 0
    for c in clusters:
        if c.side == "short_liq":
            assert c.price > price
            assert c.distance_pct > 0
        else:
            assert c.price < price
            assert c.distance_pct < 0
        assert 0.0 <= c.intensity <= 1.0
        assert c.estimated_usd > 0


def test_trapped_shorts_scores_higher_on_short_squeeze():
    candles = _make_candles(120, start_price=60000.0, trend=0.0005)
    price = candles[-1].close
    venues = [
        VenueSnapshot(
            venue="binance",
            symbol="BTCUSDT",
            mark_price=price,
            index_price=price * 1.001,
            funding_rate_8h_pct=-0.028,
            open_interest_usd=4_000_000_000,
            volume_24h_usd=12_000_000_000,
            basis_bps=-10.0,
        ),
        VenueSnapshot(
            venue="bybit",
            symbol="BTCUSDT",
            mark_price=price,
            index_price=price * 1.001,
            funding_rate_8h_pct=-0.032,
            open_interest_usd=2_500_000_000,
            volume_24h_usd=7_000_000_000,
            basis_bps=-12.0,
        ),
    ]
    oi_hist = [{"time": c.time, "oi_usd": 6_000_000_000 * (1.0 + 0.003 * max(0, i - 100))} for i, c in enumerate(candles)]
    fund_hist = [{"time": c.time, "funding_pct": 0.005} for c in candles[:40]]
    ls_ratios = {
        "top": [{"longShortRatio": "1.95"}],
        "global": [{"longShortRatio": "1.15"}],
        "taker": [{"buySellRatio": "1.18"}],
    }
    clusters = estimate_liquidation_clusters(candles, price, 6_500_000_000.0, oi_hist)
    ob = summarize_orderbook(
        {
            "bids": [[price * 0.996, 120.0], [price * 0.992, 150.0]],
            "asks": [[price * 1.004, 35.0], [price * 1.008, 40.0]],
        },
        price,
    )
    features = extract_quant_features(venues, candles, oi_hist, fund_hist, ls_ratios, clusters)
    short_score, long_score, _, _ = compute_squeeze_scores(features, ob)

    assert features.regime == DerivativesRegime.TRAPPED_SHORTS
    assert short_score > long_score + 20.0
    assert short_score >= 55.0
    assert ob.ask_vacuum_ratio > 1.5


def test_event_backtester_produces_valid_metrics():
    candles = _make_candles(200, start_price=100.0, trend=0.001)
    oi_hist = [{"time": c.time, "oi_usd": 100_000_000 * (1.0 + 0.002 * i)} for i, c in enumerate(candles)]
    fund_hist = [{"time": c.time, "funding_pct": -0.02 if i % 15 == 0 else 0.002} for i, c in enumerate(candles)]
    res = run_squeeze_event_backtest(
        symbol="TESTUSDT",
        candles_1h=candles,
        oi_hist_1h=oi_hist,
        funding_hist=fund_hist,
        direction="SHORT_SQUEEZE",
        score_threshold=35.0,
        lookback_days=8,
    )
    assert res.symbol == "TESTUSDT"
    assert res.total_signals >= 1
    assert 0.0 <= res.hit_rate_12h_pct <= 100.0
