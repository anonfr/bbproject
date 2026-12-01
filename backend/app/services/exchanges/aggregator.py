"""Multi-venue derivatives aggregator, WebSocket liquidation hub, and cached deep-dive engine."""

from __future__ import annotations

import asyncio
import logging
import time
from collections import deque

import httpx

from app.config import settings
from app.models.schemas import (
    AiStrategistThesis,
    AssetDetailResponse,
    EventBacktestResult,
    LiveLiquidationEvent,
    ScannerRow,
    VenueSnapshot,
)
from app.services.ai.strategist import generate_ai_thesis
from app.services.exchanges.binance import BinanceFuturesClient, stream_binance_liquidations
from app.services.exchanges.bybit import BybitLinearClient, stream_bybit_liquidations
from app.services.exchanges.hyperliquid import HyperliquidClient
from app.services.exchanges.okx import OkxSwapClient, stream_okx_liquidations
from app.services.exchanges.symbols import get_spec
from app.services.quant.backtester import run_squeeze_event_backtest
from app.services.quant.features import extract_quant_features, summarize_orderbook
from app.services.quant.liquidation import estimate_liquidation_clusters
from app.services.quant.scorer import compute_squeeze_scores

logger = logging.getLogger(__name__)


class MarketAggregator:
    def __init__(self) -> None:
        self.http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(settings.http_timeout_seconds),
            headers={"User-Agent": "SqueezeRadarAI/1.0"},
        )
        self.binance = BinanceFuturesClient(self.http_client)
        self.bybit = BybitLinearClient(self.http_client)
        self.okx = OkxSwapClient(self.http_client)
        self.hyperliquid = HyperliquidClient(self.http_client)

        self.scanner_rows: list[ScannerRow] = []
        self.venue_map: dict[str, list[VenueSnapshot]] = {}
        self.liq_buffer: deque[LiveLiquidationEvent] = deque(maxlen=250)
        self.ws_subscribers: set[asyncio.Queue] = set()
        self.last_refresh_ts: int = 0
        self.stop_event = asyncio.Event()
        self._bg_tasks: list[asyncio.Task] = []
        self._refresh_lock = asyncio.Lock()

        # Tiered TTL caches to stay well inside exchange rate limits
        self._asset_cache: dict[str, tuple[float, AssetDetailResponse]] = {}
        self._backtest_cache: dict[tuple[str, str, float, int], tuple[float, EventBacktestResult]] = {}
        self._ai_cache: dict[tuple[str, str, float], tuple[float, AiStrategistThesis]] = {}
        self._funding_cache: dict[str, tuple[float, list[dict]]] = {}  # 10 min TTL
        self._ls_cache: dict[str, tuple[float, dict]] = {}  # 3 min TTL

    async def start(self) -> None:
        # Start WebSockets and initial scanner warmup in background so HTTP binds immediately
        self._bg_tasks = [
            asyncio.create_task(self._initial_warmup(), name="initial-warmup"),
            asyncio.create_task(self._scanner_loop(), name="scanner-loop"),
            asyncio.create_task(stream_binance_liquidations(self._on_liquidation, self.stop_event), name="ws-binance"),
            asyncio.create_task(
                stream_bybit_liquidations(settings.universe, self._on_liquidation, self.stop_event),
                name="ws-bybit",
            ),
            asyncio.create_task(
                stream_okx_liquidations(self._on_liquidation, self.stop_event, self.okx),
                name="ws-okx",
            ),
        ]

    async def _initial_warmup(self) -> None:
        try:
            await self.refresh_scanner()
            await self._broadcast_scanner()
        except Exception as exc:
            logger.warning("Initial scanner warmup error: %s", exc)

    async def stop(self) -> None:
        self.stop_event.set()
        for t in self._bg_tasks:
            t.cancel()
        try:
            await asyncio.wait_for(
                asyncio.gather(*self._bg_tasks, return_exceptions=True),
                timeout=2.0,
            )
        except asyncio.TimeoutError:
            pass
        try:
            await asyncio.wait_for(self.http_client.aclose(), timeout=1.5)
        except Exception:
            pass

    async def _on_liquidation(self, evt: LiveLiquidationEvent) -> None:
        if evt.base not in settings.universe:
            return
        self.liq_buffer.appendleft(evt)
        payload = {"type": "liquidation", "data": evt.model_dump()}
        dead: list[asyncio.Queue] = []
        for q in self.ws_subscribers:
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                dead.append(q)
        for q in dead:
            self.ws_subscribers.discard(q)

    async def _broadcast_scanner(self) -> None:
        payload = {
            "type": "scanner",
            "data": [r.model_dump() for r in self.scanner_rows],
            "updated_at": self.last_refresh_ts,
        }
        for q in list(self.ws_subscribers):
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                pass

    async def _scanner_loop(self) -> None:
        while not self.stop_event.is_set():
            await asyncio.sleep(settings.scanner_refresh_seconds)
            if self.stop_event.is_set():
                break
            try:
                await self.refresh_scanner()
                await self._broadcast_scanner()
            except Exception as exc:
                logger.warning("Scanner refresh loop error: %s", exc)

    async def _get_cached_funding_history(self, base: str, limit: int = 80) -> list[dict]:
        now = time.time()
        if base in self._funding_cache:
            ts, cached = self._funding_cache[base]
            if (now - ts) < 600.0 and len(cached) >= min(limit, 30):
                return cached
        try:
            data = await self.binance.fetch_funding_history(base, limit=limit)
            if data:
                self._funding_cache[base] = (now, data)
                return data
        except Exception:
            pass
        return self._funding_cache.get(base, (0.0, []))[1]

    async def _get_cached_ls_ratios(self, base: str, limit: int = 48) -> dict:
        now = time.time()
        if base in self._ls_cache:
            ts, cached = self._ls_cache[base]
            if (now - ts) < 180.0:
                return cached
        try:
            data = await self.binance.fetch_long_short_ratios(base, period="15m", limit=limit)
            if data:
                self._ls_cache[base] = (now, data)
                return data
        except Exception:
            pass
        return self._ls_cache.get(base, (0.0, {}))[1]

    async def _fetch_klines_with_fallback(self, base: str, interval: str, limit: int):
        try:
            bars = await self.binance.fetch_klines(base, interval=interval, limit=limit)
            if bars:
                return bars
        except Exception as exc:
            logger.debug("Binance klines fallback to Bybit for %s (%s): %s", base, interval, exc)
        try:
            return await self.bybit.fetch_klines(base, interval=interval, limit=limit)
        except Exception:
            return []

    async def _fetch_orderbook_with_fallback(self, base: str, limit: int = 500) -> dict | None:
        try:
            ob = await self.binance.fetch_orderbook(base, limit=limit)
            if ob and (ob.get("bids") or ob.get("asks")):
                return ob
        except Exception:
            pass
        try:
            return await self.bybit.fetch_orderbook(base, limit=min(limit, 200))
        except Exception:
            return None

    async def refresh_scanner(self) -> list[ScannerRow]:
        async with self._refresh_lock:
            bases = settings.universe
            bn_res, bb_res, okx_res, hl_res = await asyncio.gather(
                self.binance.fetch_all_market_snapshots(bases),
                self.bybit.fetch_all_market_snapshots(bases),
                self.okx.fetch_all_market_snapshots(bases),
                self.hyperliquid.fetch_all_market_snapshots(bases),
                return_exceptions=True,
            )

            bn = bn_res if isinstance(bn_res, dict) else {}
            bb = bb_res if isinstance(bb_res, dict) else {}
            okx = okx_res if isinstance(okx_res, dict) else {}
            hl = hl_res if isinstance(hl_res, dict) else {}

            sem = asyncio.Semaphore(8)

            async def _score_base(base: str) -> ScannerRow | None:
                venues: list[VenueSnapshot] = []
                for source in (bn, bb, okx, hl):
                    if base in source:
                        venues.append(source[base])
                if not venues:
                    return None

                self.venue_map[base] = venues
                async with sem:
                    c_res, oi_res, f_res, ls_res, ob_res = await asyncio.gather(
                        self._fetch_klines_with_fallback(base, interval="15m", limit=240),
                        self.binance.fetch_oi_history(base, period="15m", limit=96),
                        self._get_cached_funding_history(base, limit=60),
                        self._get_cached_ls_ratios(base, limit=12),
                        self._fetch_orderbook_with_fallback(base, limit=100),
                        return_exceptions=True,
                    )

                candles = c_res if isinstance(c_res, list) else []
                oi_hist = oi_res if isinstance(oi_res, list) else []
                fund_hist = f_res if isinstance(f_res, list) else []
                ls_ratios = ls_res if isinstance(ls_res, dict) else {}
                orderbook_raw = ob_res if isinstance(ob_res, dict) else None

                price = candles[-1].close if candles else venues[0].mark_price
                total_oi = sum(v.open_interest_usd for v in venues)
                # Standardized 15m scoring cluster config (matches get_asset_detail invariant)
                clusters = estimate_liquidation_clusters(
                    candles, price, total_oi, oi_hist, interval="15m"
                )
                ob_summary = summarize_orderbook(orderbook_raw, price)
                features = extract_quant_features(venues, candles, oi_hist, fund_hist, ls_ratios, clusters)
                short_score, long_score, _, _ = compute_squeeze_scores(features, ob_summary)

                if short_score >= long_score + 6.0 and short_score >= 32.0:
                    bias = "SHORT_SQUEEZE"
                    mag_pct = features.nearest_short_cluster_pct
                    mag_usd = features.nearest_short_cluster_usd
                elif long_score >= short_score + 6.0 and long_score >= 32.0:
                    bias = "LONG_SQUEEZE"
                    mag_pct = features.nearest_long_cluster_pct
                    mag_usd = features.nearest_long_cluster_usd
                else:
                    bias = "NEUTRAL"
                    mag_pct = features.nearest_short_cluster_pct
                    mag_usd = features.nearest_short_cluster_usd

                return ScannerRow(
                    base=base,
                    symbol=get_spec(base).binance,
                    price=price,
                    price_change_24h_pct=features.price_change_24h_pct,
                    oi_total_usd=features.oi_total_usd,
                    oi_change_4h_pct=features.oi_change_4h_pct,
                    weighted_funding_8h_pct=features.weighted_funding_8h_pct,
                    funding_zscore=features.funding_zscore,
                    short_squeeze_score=short_score,
                    long_squeeze_score=long_score,
                    dominant_bias=bias,
                    regime=features.regime,
                    nearest_magnet_pct=mag_pct,
                    nearest_magnet_usd=mag_usd,
                    venues_online=len(venues),
                    updated_at=int(time.time()),
                )

            rows_raw = await asyncio.gather(*[_score_base(b) for b in bases])
            rows = [r for r in rows_raw if r is not None]
            rows.sort(key=lambda r: max(r.short_squeeze_score, r.long_squeeze_score), reverse=True)
            self.scanner_rows = rows
            self.last_refresh_ts = int(time.time())
            return rows

    async def get_asset_detail(self, base: str, interval: str = "15m") -> AssetDetailResponse:
        b = base.upper().replace("USDT", "").replace("-SWAP", "").strip("/")
        if not b:
            raise ValueError("Empty symbol")

        now = time.time()
        cache_key = f"{b}:{interval}"
        if cache_key in self._asset_cache:
            ts, cached = self._asset_cache[cache_key]
            if now - ts < 12.0:
                return cached

        venues = self.venue_map.get(b, [])
        if not venues:
            bn, bb, okx, hl = await asyncio.gather(
                self.binance.fetch_all_market_snapshots([b]),
                self.bybit.fetch_all_market_snapshots([b]),
                self.okx.fetch_all_market_snapshots([b]),
                self.hyperliquid.fetch_all_market_snapshots([b]),
                return_exceptions=True,
            )
            for src in (bn, bb, okx, hl):
                if isinstance(src, dict) and b in src:
                    venues.append(src[b])
            if venues:
                self.venue_map[b] = venues

        chart_req = self._fetch_klines_with_fallback(b, interval=interval, limit=1000)
        chart_oi_req = self.binance.fetch_oi_history(b, period=interval, limit=200)
        feat_candles_req = (
            self._fetch_klines_with_fallback(b, interval="15m", limit=240)
            if interval != "15m"
            else asyncio.sleep(0, result=None)
        )
        feat_oi_req = (
            self.binance.fetch_oi_history(b, period="15m", limit=96)
            if interval != "15m"
            else asyncio.sleep(0, result=None)
        )
        candles_res, chart_oi_res, feat_candles_res, feat_oi_res, fund_res, ls_res, ob_res = await asyncio.gather(
            chart_req,
            chart_oi_req,
            feat_candles_req,
            feat_oi_req,
            self._get_cached_funding_history(b, limit=80),
            self._get_cached_ls_ratios(b, limit=48),
            self._fetch_orderbook_with_fallback(b, limit=500),
            return_exceptions=True,
        )

        candles = candles_res if isinstance(candles_res, list) else []
        chart_oi_hist = chart_oi_res if isinstance(chart_oi_res, list) else []

        if not venues and not candles:
            raise ValueError(f"Symbol {b} not found on tracked venues")

        feat_candles = (
            feat_candles_res if isinstance(feat_candles_res, list) and feat_candles_res else candles[-240:]
        )
        oi_hist = feat_oi_res if isinstance(feat_oi_res, list) and feat_oi_res else chart_oi_hist[-96:]
        fund_hist = fund_res if isinstance(fund_res, list) else []
        ls_ratios = ls_res if isinstance(ls_res, dict) else {}
        ob_raw = ob_res if isinstance(ob_res, dict) else None

        price = feat_candles[-1].close if feat_candles else (venues[0].mark_price if venues else 0.0)
        total_oi = sum(v.open_interest_usd for v in venues) or (oi_hist[-1]["oi_usd"] if oi_hist else 1.0)

        # Timeframe-adaptive clusters for Chart & Ladder display
        display_clusters = estimate_liquidation_clusters(
            candles, price, total_oi, chart_oi_hist, interval=interval
        )
        # Standardized 15m clusters (240 candles + 96 OI bars) for invariant Squeeze Score across timeframes
        scoring_clusters = estimate_liquidation_clusters(
            feat_candles, price, total_oi, oi_hist, interval="15m"
        )

        ob_summary = summarize_orderbook(ob_raw, price)
        features = extract_quant_features(venues, feat_candles, oi_hist, fund_hist, ls_ratios, scoring_clusters)
        short_score, long_score, brk_short, brk_long = compute_squeeze_scores(features, ob_summary)

        if short_score >= long_score + 6.0 and short_score >= 32.0:
            bias = "SHORT_SQUEEZE"
        elif long_score >= short_score + 6.0 and long_score >= 32.0:
            bias = "LONG_SQUEEZE"
        else:
            bias = "NEUTRAL"

        recent_liqs = [e for e in self.liq_buffer if e.base == b][:30]
        detail = AssetDetailResponse(
            base=b,
            symbol=get_spec(b).binance,
            updated_at=int(now),
            short_squeeze_score=short_score,
            long_squeeze_score=long_score,
            dominant_bias=bias,
            breakdown_short=brk_short,
            breakdown_long=brk_long,
            features=features,
            venues=venues,
            orderbook=ob_summary,
            clusters=display_clusters,
            candles=candles,
            oi_history=chart_oi_hist,
            funding_history=fund_hist,
            recent_liquidations=recent_liqs,
        )
        self._asset_cache[cache_key] = (now, detail)
        return detail

    async def run_backtest(
        self,
        base: str,
        direction: str = "SHORT_SQUEEZE",
        score_threshold: float = 40.0,
        lookback_days: int = 20,
    ) -> EventBacktestResult:
        b = base.upper().replace("USDT", "").replace("-SWAP", "").strip("/")
        if not b:
            raise ValueError("Empty symbol")

        eff_days = min(20, max(7, lookback_days))
        key = (b, direction, score_threshold, eff_days)
        now = time.time()
        if key in self._backtest_cache:
            ts, cached = self._backtest_cache[key]
            if now - ts < 120.0:
                return cached

        limit_bars = min(500, eff_days * 24)
        c_res, oi_res, f_res = await asyncio.gather(
            self._fetch_klines_with_fallback(b, interval="1h", limit=limit_bars),
            self.binance.fetch_oi_history(b, period="1h", limit=limit_bars),
            self._get_cached_funding_history(b, limit=min(200, eff_days * 3 + 30)),
            return_exceptions=True,
        )
        candles_1h = c_res if isinstance(c_res, list) else []
        oi_1h = oi_res if isinstance(oi_res, list) else []
        fund_hist = f_res if isinstance(f_res, list) else []

        if not candles_1h:
            raise ValueError(f"Symbol {b} not found or lacks 1h history on tracked venues")

        res = run_squeeze_event_backtest(
            symbol=get_spec(b).binance,
            candles_1h=candles_1h,
            oi_hist_1h=oi_1h,
            funding_hist=fund_hist,
            direction=direction,
            score_threshold=score_threshold,
            lookback_days=eff_days,
        )
        self._backtest_cache[key] = (now, res)
        return res

    async def analyze_asset(
        self,
        base: str,
        direction: str | None = None,
        threshold: float = 40.0,
    ) -> AiStrategistThesis:
        b = base.upper().replace("USDT", "").replace("-SWAP", "").strip("/")
        detail = await self.get_asset_detail(b, interval="15m")
        bt_dir = direction or (
            "SHORT_SQUEEZE" if detail.short_squeeze_score >= detail.long_squeeze_score else "LONG_SQUEEZE"
        )
        key = (b, bt_dir, threshold)
        now = time.time()
        if key in self._ai_cache:
            ts, cached = self._ai_cache[key]
            if now - ts < 60.0:
                return cached

        backtest = await self.run_backtest(b, direction=bt_dir, score_threshold=threshold, lookback_days=20)
        thesis = await generate_ai_thesis(detail, backtest)
        self._ai_cache[key] = (now, thesis)
        return thesis
