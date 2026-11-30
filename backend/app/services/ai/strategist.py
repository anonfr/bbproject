"""AI Microstructure Strategist: LLM-backed with deterministic quant-reasoning fallback."""

from __future__ import annotations

import json
import time

import httpx

from app.config import settings
from app.models.schemas import AiStrategistThesis, AssetDetailResponse, EventBacktestResult


def _build_quant_prompt_context(detail: AssetDetailResponse, backtest: EventBacktestResult | None) -> dict:
    f = detail.features
    top_short = sorted(
        [c for c in detail.clusters if c.side == "short_liq"],
        key=lambda c: c.estimated_usd,
        reverse=True,
    )[:3]
    top_long = sorted(
        [c for c in detail.clusters if c.side == "long_liq"],
        key=lambda c: c.estimated_usd,
        reverse=True,
    )[:3]

    return {
        "symbol": detail.symbol,
        "price": f.price,
        "regime": f.regime.value,
        "short_squeeze_score": detail.short_squeeze_score,
        "long_squeeze_score": detail.long_squeeze_score,
        "dominant_bias": detail.dominant_bias,
        "oi_total_usd": f.oi_total_usd,
        "oi_change_1h_pct": f.oi_change_1h_pct,
        "oi_change_4h_pct": f.oi_change_4h_pct,
        "weighted_funding_8h_pct": f.weighted_funding_8h_pct,
        "funding_zscore": f.funding_zscore,
        "funding_dispersion_bps": f.funding_dispersion_bps,
        "taker_buy_sell_ratio_1h": f.taker_buy_sell_ratio_1h,
        "cvd_4h_slope": f.cvd_4h_slope,
        "top_trader_ls_ratio": f.top_trader_ls_ratio,
        "global_ls_ratio": f.global_ls_ratio,
        "ask_vacuum_ratio": detail.orderbook.ask_vacuum_ratio,
        "top_short_clusters": [{"price": c.price, "usd": c.estimated_usd, "dist_pct": c.distance_pct} for c in top_short],
        "top_long_clusters": [{"price": c.price, "usd": c.estimated_usd, "dist_pct": c.distance_pct} for c in top_long],
        "backtest_summary": (
            {
                "signals": backtest.total_signals,
                "hit_rate_12h_pct": backtest.hit_rate_12h_pct,
                "edge_over_baseline_pct": backtest.edge_over_baseline_pct,
                "avg_return_12h_pct": backtest.avg_return_12h_pct,
                "profit_factor": backtest.profit_factor,
            }
            if backtest
            else None
        ),
    }


def _deterministic_quant_thesis(
    detail: AssetDetailResponse, backtest: EventBacktestResult | None
) -> AiStrategistThesis:
    """Zero-hallucination deterministic microstructure strategist when no external LLM key is set."""
    f = detail.features
    ob = detail.orderbook
    short_clusters = sorted(
        [c for c in detail.clusters if c.side == "short_liq"],
        key=lambda c: c.estimated_usd,
        reverse=True,
    )
    long_clusters = sorted(
        [c for c in detail.clusters if c.side == "long_liq"],
        key=lambda c: c.estimated_usd,
        reverse=True,
    )

    is_short_sq = detail.short_squeeze_score >= detail.long_squeeze_score
    active_score = detail.short_squeeze_score if is_short_sq else detail.long_squeeze_score
    bias = detail.dominant_bias

    def _fmt_px(px: float) -> str:
        return f"${px:,.6f}" if px < 1 else f"${px:,.4f}" if px < 100 else f"${px:,.2f}"

    def _fmt_usd(u: float) -> str:
        return f"${u/1e6:.2f}M" if u >= 1e6 else f"${u/1e3:.0f}K"

    if bias == "SHORT_SQUEEZE":
        headline = f"Short-Squeeze Setup Building on {detail.base} (Score {detail.short_squeeze_score:.0f}/100)"
        primary_targets = short_clusters[:3]
        magnet_targets = [
            f"{_fmt_px(c.price)} (+{c.distance_pct:.2f}% | ~{_fmt_usd(c.estimated_usd)} {c.dominant_leverage} shorts)"
            for c in primary_targets
        ] or ["No dense untouched short cluster within +14%"]
        trigger_px = primary_targets[0].price if primary_targets else f.price * (1 + f.atr_4h_pct / 200)
        trigger_zone = (
            f"Break & hold above {_fmt_px(f.price * 1.004)} with taker ratio > 1.05x to ignite first cluster at {_fmt_px(trigger_px)}"
        )
        inval_px = long_clusters[0].price if long_clusters else f.price * (1 - max(1.2, f.atr_4h_pct) / 100)
        inval = f"Sustained 15m close below {_fmt_px(inval_px)} with OI unwinding (-3%+ OI drop) invalidates trapped-short thesis."
    elif bias == "LONG_SQUEEZE":
        headline = f"Crowded-Long Cascade Risk on {detail.base} (Score {detail.long_squeeze_score:.0f}/100)"
        primary_targets = long_clusters[:3]
        magnet_targets = [
            f"{_fmt_px(c.price)} ({c.distance_pct:.2f}% | ~{_fmt_usd(c.estimated_usd)} {c.dominant_leverage} longs)"
            for c in primary_targets
        ] or ["No dense untouched long cluster within -14%"]
        trigger_px = primary_targets[0].price if primary_targets else f.price * (1 - f.atr_4h_pct / 200)
        trigger_zone = (
            f"Loss of {_fmt_px(f.price * 0.996)} bid support triggers cascading liquidations toward {_fmt_px(trigger_px)}"
        )
        inval_px = short_clusters[0].price if short_clusters else f.price * (1 + max(1.2, f.atr_4h_pct) / 100)
        inval = f"Reclaim of {_fmt_px(inval_px)} accompanied by rising spot/taker CVD neutralizes flush risk."
    else:
        headline = f"Balanced Derivatives Microstructure on {detail.base} — Await Leverage Imbalance"
        magnet_targets = [
            *(
                [f"Upside Magnet: {_fmt_px(short_clusters[0].price)} (+{short_clusters[0].distance_pct:.2f}%, {_fmt_usd(short_clusters[0].estimated_usd)})"]
                if short_clusters
                else []
            ),
            *(
                [f"Downside Magnet: {_fmt_px(long_clusters[0].price)} ({long_clusters[0].distance_pct:.2f}%, {_fmt_usd(long_clusters[0].estimated_usd)})"]
                if long_clusters
                else []
            ),
        ] or ["Liquidity evenly distributed"]
        trigger_zone = f"Wait for OI 4h Δ > +2.5% paired with funding Z-score |Z| > 1.0 before committing directional size."
        inval = f"Avoid mid-range chop inside ±{f.atr_4h_pct:.2f}% 4h ATR envelope."

    # Diagnosis prose grounded strictly in observed metrics
    bt_note = ""
    if backtest and backtest.total_signals > 0:
        bt_note = (
            f" Historical 21d event study shows {backtest.hit_rate_12h_pct:.1f}% 12h hit rate "
            f"({backtest.edge_over_baseline_pct:+.1f}% edge vs baseline, PF {backtest.profit_factor:.2f}) across {backtest.total_signals} signals."
        )

    regime_diag = (
        f"{detail.base} is currently in {f.regime.value.replace('_', ' ')} across {len(detail.venues)} venues. "
        f"Aggregate OI stands at {_fmt_usd(f.oi_total_usd)} ({f.oi_change_4h_pct:+.2f}% over 4h) while "
        f"OI-weighted 8h funding is {f.weighted_funding_8h_pct:+.4f}% (Z={f.funding_zscore:+.2f}, cross-venue dispersion {f.funding_dispersion_bps:.2f} bps). "
        f"1h taker buy/sell ratio is {f.taker_buy_sell_ratio_1h:.2f}x with 4h CVD slope {f.cvd_4h_slope:+.3f} and "
        f"orderbook ask-vacuum ratio {ob.ask_vacuum_ratio:.2f}x.{bt_note}"
    )

    warnings: list[str] = []
    if f.funding_dispersion_bps >= 1.5:
        warnings.append(f"High cross-venue funding dispersion ({f.funding_dispersion_bps:.2f} bps) — watch for venue-specific basis snapbacks.")
    if is_short_sq and f.cvd_4h_slope < -0.05:
        warnings.append(f"Negative 4h CVD slope ({f.cvd_4h_slope:+.3f}) indicates passive sellers still absorbing; wait for taker buy confirmation.")
    if not is_short_sq and f.cvd_4h_slope > 0.05:
        warnings.append(f"Positive 4h CVD slope ({f.cvd_4h_slope:+.3f}) shows active dip buying — shorting into spot bids carries squeeze risk.")
    if ob.nearest_ask_wall_price and is_short_sq:
        warnings.append(f"Resting ask wall detected near {_fmt_px(ob.nearest_ask_wall_price)} ({_fmt_usd(ob.nearest_ask_wall_usd)}) — may stall initial breakout.")
    if not warnings:
        warnings.append("Monitor 4h OI delta: if OI collapses before magnet sweep, squeeze fuel is dissipating via organic exits.")

    playbook = [
        f"1. Confirm trigger: verify 15m volume spike (>1.5x median) & live liquidation tape firing on {bias.replace('_', ' ').lower()} side.",
        f"2. Scale out 50% at primary cluster ({magnet_targets[0].split('|')[0].strip()}) where cascading market orders peak.",
        f"3. Trail stop behind VWAP / nearest untouched opposing liquidity pocket; respect invalidation unconditionally.",
    ]

    conf = int(min(92, max(28, round(active_score * 0.95 + (5 if backtest and backtest.edge_over_baseline_pct > 5 else 0)))))

    return AiStrategistThesis(
        symbol=detail.symbol,
        generated_at=int(time.time()),
        engine_mode="quant_reasoning_engine",
        headline=headline,
        bias=bias,
        confidence=conf,
        regime_diagnosis=regime_diag,
        trigger_zone=trigger_zone,
        magnet_targets=magnet_targets,
        invalidation_level=inval,
        trap_warnings=warnings,
        execution_playbook=playbook,
        cited_metrics={
            "OI Total": _fmt_usd(f.oi_total_usd),
            "OI 4h Δ": f"{f.oi_change_4h_pct:+.2f}%",
            "Weighted Funding": f"{f.weighted_funding_8h_pct:+.4f}% (Z={f.funding_zscore:+.2f})",
            "Taker Buy/Sell": f"{f.taker_buy_sell_ratio_1h:.2f}x",
            "Ask Vacuum": f"{ob.ask_vacuum_ratio:.2f}x",
            "Whale vs Retail L/S": f"{f.top_trader_ls_ratio:.2f} vs {f.global_ls_ratio:.2f}",
        },
    )


async def generate_ai_thesis(
    detail: AssetDetailResponse,
    backtest: EventBacktestResult | None,
) -> AiStrategistThesis:
    """Use Gemini or OpenAI when configured; seamlessly fall back to deterministic quant reasoning."""
    context = _build_quant_prompt_context(detail, backtest)
    fallback = _deterministic_quant_thesis(detail, backtest)

    system_prompt = (
        "You are an institutional crypto derivatives microstructure strategist. "
        "Given exact live multi-venue derivatives metrics, liquidation cluster levels, orderbook depth vacuum, "
        "and historical event-study backtest stats, produce a concise, strictly grounded JSON trade thesis. "
        "NEVER invent numbers not present in the input JSON. Return ONLY valid JSON with keys: "
        "headline (str), bias ('SHORT_SQUEEZE'|'LONG_SQUEEZE'|'NEUTRAL'), confidence (int 0-100), "
        "regime_diagnosis (str), trigger_zone (str), magnet_targets (list[str]), invalidation_level (str), "
        "trap_warnings (list[str]), execution_playbook (list[str])."
    )

    if settings.gemini_api_key:
        try:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
            )
            payload = {
                "contents": [
                    {
                        "role": "user",
                        "parts": [{"text": f"{system_prompt}\n\nDATA:\n{json.dumps(context)}"}],
                    }
                ],
                "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
            }
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.post(url, json=payload)
                if r.status_code == 200:
                    txt = r.json()["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = json.loads(txt)
                    return AiStrategistThesis(
                        symbol=detail.symbol,
                        generated_at=int(time.time()),
                        engine_mode="gemini",
                        headline=parsed["headline"],
                        bias=parsed["bias"],
                        confidence=int(parsed["confidence"]),
                        regime_diagnosis=parsed["regime_diagnosis"],
                        trigger_zone=parsed["trigger_zone"],
                        magnet_targets=parsed["magnet_targets"],
                        invalidation_level=parsed["invalidation_level"],
                        trap_warnings=parsed["trap_warnings"],
                        execution_playbook=parsed["execution_playbook"],
                        cited_metrics=fallback.cited_metrics,
                    )
        except Exception:
            pass

    if settings.openai_api_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={
                        "model": settings.openai_model,
                        "response_format": {"type": "json_object"},
                        "temperature": 0.2,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": json.dumps(context)},
                        ],
                    },
                )
                if r.status_code == 200:
                    parsed = json.loads(r.json()["choices"][0]["message"]["content"])
                    return AiStrategistThesis(
                        symbol=detail.symbol,
                        generated_at=int(time.time()),
                        engine_mode="openai",
                        headline=parsed["headline"],
                        bias=parsed["bias"],
                        confidence=int(parsed["confidence"]),
                        regime_diagnosis=parsed["regime_diagnosis"],
                        trigger_zone=parsed["trigger_zone"],
                        magnet_targets=parsed["magnet_targets"],
                        invalidation_level=parsed["invalidation_level"],
                        trap_warnings=parsed["trap_warnings"],
                        execution_playbook=parsed["execution_playbook"],
                        cited_metrics=fallback.cited_metrics,
                    )
        except Exception:
            pass

    return fallback
