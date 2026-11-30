"""Historical Event-Study Backtester for SqueezeRadar signal validation."""

from __future__ import annotations

import numpy as np

from app.models.schemas import BacktestTradeSample, CandleBar, EventBacktestResult


def run_squeeze_event_backtest(
    symbol: str,
    candles_1h: list[CandleBar],
    oi_hist_1h: list[dict],
    funding_hist: list[dict],
    direction: str = "SHORT_SQUEEZE",
    score_threshold: float = 48.0,
    lookback_days: int = 21,
) -> EventBacktestResult:
    """Run a strictly causal historical event study over 1h bars.

    At each bar t (with enough trailing history and 12h forward window):
    - Compute causal squeeze score using ONLY data <= t (rolling funding z-score, 4h OI delta,
      4h taker CVD imbalance, and volatility compression).
    - Trigger when score >= score_threshold (with 6-hour cooldown between signals).
    - Compare against unconditional baseline return probability over the exact same window.
    """
    if len(candles_1h) < 60:
        return EventBacktestResult(
            symbol=symbol,
            lookback_days=lookback_days,
            score_threshold=score_threshold,
            direction="SHORT_SQUEEZE" if direction == "SHORT_SQUEEZE" else "LONG_SQUEEZE",
            total_signals=0,
            hit_rate_4h_pct=0.0,
            hit_rate_12h_pct=0.0,
            avg_return_4h_pct=0.0,
            avg_return_12h_pct=0.0,
            avg_mfe_12h_pct=0.0,
            avg_mae_12h_pct=0.0,
            profit_factor=0.0,
            baseline_win_rate_pct=50.0,
            edge_over_baseline_pct=0.0,
            samples=[],
        )

    # Align OI & funding by closest prior timestamp
    oi_sorted = sorted(oi_hist_1h, key=lambda x: x["time"])
    fund_sorted = sorted(funding_hist, key=lambda x: x["time"])

    def _lookup_prior(series: list[dict], ts: int, key: str, default: float) -> float:
        val = default
        for item in series:
            if item["time"] <= ts:
                val = float(item[key])
            else:
                break
        return val

    # Pre-collect aligned series
    oi_series = [_lookup_prior(oi_sorted, b.time, "oi_usd", 0.0) for b in candles_1h]
    fund_series = [_lookup_prior(fund_sorted, b.time, "funding_pct", 0.0) for b in candles_1h]

    is_short = direction == "SHORT_SQUEEZE"
    samples: list[BacktestTradeSample] = []
    baseline_hits = 0
    baseline_total = 0
    last_signal_idx = -99

    start_idx = 24
    end_idx = len(candles_1h) - 13  # Need 12h forward bars

    for t in range(start_idx, end_idx):
        entry = candles_1h[t].close
        ret_12h_raw = ((candles_1h[t + 12].close - entry) / entry) * 100.0
        dir_ret_12h = ret_12h_raw if is_short else -ret_12h_raw
        baseline_total += 1
        if dir_ret_12h > 0:
            baseline_hits += 1

        # Causal feature calculation up to t
        f_window = fund_series[max(0, t - 24) : t + 1]
        f_cur = fund_series[t]
        f_mean = float(np.mean(f_window))
        f_std = max(float(np.std(f_window)), 0.004)
        f_z = (f_cur - f_mean) / f_std

        oi_now = oi_series[t]
        oi_4h_ago = oi_series[t - 4]
        oi_4h_pct = ((oi_now - oi_4h_ago) / oi_4h_ago * 100.0) if oi_4h_ago > 0 else 0.0

        recent_4 = candles_1h[t - 3 : t + 1]
        tot_v = sum(b.volume for b in recent_4) or 1.0
        cvd_4 = sum(b.cvd_delta for b in recent_4) / tot_v

        p_4h = ((entry - candles_1h[t - 4].close) / candles_1h[t - 4].close) * 100.0

        if is_short:
            f_pts = np.clip((max(0.0, -f_cur) / 0.025 * 0.55 + max(0.0, -f_z) / 2.0 * 0.45) * 38.0, 0.0, 38.0)
            oi_pts = np.clip((max(0.0, oi_4h_pct) / 4.5) * (1.0 if p_4h > -2.0 else 0.5) * 32.0, 0.0, 32.0)
            cvd_pts = np.clip(((cvd_4 + 0.05) / 0.25) * 30.0, 0.0, 30.0)
        else:
            f_pts = np.clip((max(0.0, f_cur - 0.006) / 0.03 * 0.55 + max(0.0, f_z) / 2.0 * 0.45) * 38.0, 0.0, 38.0)
            oi_pts = np.clip((max(0.0, oi_4h_pct) / 4.5) * (1.0 if p_4h < 2.0 else 0.5) * 32.0, 0.0, 32.0)
            cvd_pts = np.clip(((-cvd_4 + 0.05) / 0.25) * 30.0, 0.0, 30.0)

        score = float(round(f_pts + oi_pts + cvd_pts, 1))
        if score >= score_threshold and (t - last_signal_idx) >= 6:
            last_signal_idx = t
            fwd_4 = candles_1h[t + 4].close
            fwd_12 = candles_1h[t + 12].close
            ret_4 = ((fwd_4 - entry) / entry) * 100.0
            ret_12 = ((fwd_12 - entry) / entry) * 100.0
            fwd_bars = candles_1h[t + 1 : t + 13]
            max_h = max(b.high for b in fwd_bars)
            min_l = min(b.low for b in fwd_bars)

            if is_short:
                mfe = ((max_h - entry) / entry) * 100.0
                mae = ((min_l - entry) / entry) * 100.0
                dir_4, dir_12 = ret_4, ret_12
            else:
                mfe = ((entry - min_l) / entry) * 100.0
                mae = ((entry - max_h) / entry) * 100.0
                dir_4, dir_12 = -ret_4, -ret_12

            samples.append(
                BacktestTradeSample(
                    timestamp=candles_1h[t].time,
                    entry_price=round(entry, 6 if entry < 1 else 2),
                    squeeze_score=score,
                    direction="SHORT_SQUEEZE" if is_short else "LONG_SQUEEZE",
                    return_4h_pct=round(dir_4, 2),
                    return_12h_pct=round(dir_12, 2),
                    max_favorable_12h_pct=round(mfe, 2),
                    max_adverse_12h_pct=round(mae, 2),
                    hit=dir_12 > 0,
                )
            )

    baseline_win = (baseline_hits / baseline_total * 100.0) if baseline_total > 0 else 50.0
    if not samples:
        return EventBacktestResult(
            symbol=symbol,
            lookback_days=lookback_days,
            score_threshold=score_threshold,
            direction="SHORT_SQUEEZE" if is_short else "LONG_SQUEEZE",
            total_signals=0,
            hit_rate_4h_pct=0.0,
            hit_rate_12h_pct=0.0,
            avg_return_4h_pct=0.0,
            avg_return_12h_pct=0.0,
            avg_mfe_12h_pct=0.0,
            avg_mae_12h_pct=0.0,
            profit_factor=0.0,
            baseline_win_rate_pct=round(baseline_win, 1),
            edge_over_baseline_pct=0.0,
            samples=[],
        )

    hit_4 = sum(1 for s in samples if s.return_4h_pct > 0) / len(samples) * 100.0
    hit_12 = sum(1 for s in samples if s.return_12h_pct > 0) / len(samples) * 100.0
    gross_win = sum(s.return_12h_pct for s in samples if s.return_12h_pct > 0)
    gross_loss = abs(sum(s.return_12h_pct for s in samples if s.return_12h_pct < 0))
    pf = (gross_win / gross_loss) if gross_loss > 0 else (3.0 if gross_win > 0 else 0.0)

    return EventBacktestResult(
        symbol=symbol,
        lookback_days=lookback_days,
        score_threshold=score_threshold,
        direction="SHORT_SQUEEZE" if is_short else "LONG_SQUEEZE",
        total_signals=len(samples),
        hit_rate_4h_pct=round(hit_4, 1),
        hit_rate_12h_pct=round(hit_12, 1),
        avg_return_4h_pct=round(float(np.mean([s.return_4h_pct for s in samples])), 2),
        avg_return_12h_pct=round(float(np.mean([s.return_12h_pct for s in samples])), 2),
        avg_mfe_12h_pct=round(float(np.mean([s.max_favorable_12h_pct for s in samples])), 2),
        avg_mae_12h_pct=round(float(np.mean([s.max_adverse_12h_pct for s in samples])), 2),
        profit_factor=round(float(min(pf, 9.99)), 2),
        baseline_win_rate_pct=round(baseline_win, 1),
        edge_over_baseline_pct=round(hit_12 - baseline_win, 1),
        samples=list(reversed(samples[-15:])),
    )
