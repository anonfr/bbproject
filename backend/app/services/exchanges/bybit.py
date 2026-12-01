"""Bybit v5 Linear Perpetuals async REST + live liquidation WebSocket adapter."""

from __future__ import annotations

import asyncio
import itertools
import json
import logging
import time
from typing import Awaitable, Callable

import httpx
import websockets

from app.models.schemas import CandleBar, LiveLiquidationEvent, VenueSnapshot
from app.services.exchanges.symbols import base_from_venue_symbol, get_spec

logger = logging.getLogger(__name__)

BYBIT_API = "https://api.bybit.com"
BYBIT_WS = "wss://stream.bybit.com/v5/public/linear"

_liq_seq = itertools.count(1)

BYBIT_INTERVAL_MAP = {
    "15m": "15",
    "1h": "60",
    "4h": "240",
    "1d": "D",
}


def parse_bybit_liq_side(raw_side: str | None) -> str:
    # Bybit v5 allLiquidation S is the liquidated position side ("Buy" = Long liquidated)
    return "LONG_LIQ" if raw_side == "Buy" else "SHORT_LIQ"


class BybitLinearClient:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self._funding_intervals: dict[str, float] = {}
        self._info_ts: float = 0.0

    async def _ensure_funding_intervals(self) -> dict[str, float]:
        """Cache Bybit per-symbol funding intervals in hours (from minutes) for 1 hour."""
        now = time.time()
        if self._funding_intervals and (now - self._info_ts) < 3600.0:
            return self._funding_intervals
        try:
            r = await self.client.get(
                f"{BYBIT_API}/v5/market/instruments-info",
                params={"category": "linear", "limit": 1000},
            )
            if r.status_code == 200 and r.json().get("retCode") == 0:
                intervals: dict[str, float] = {}
                for item in r.json().get("result", {}).get("list", []):
                    sym = item.get("symbol")
                    mins = float(item.get("fundingInterval") or 480.0)
                    if sym and mins > 0:
                        intervals[sym] = mins / 60.0
                self._funding_intervals = intervals
                self._info_ts = now
        except Exception as exc:
            logger.debug("Bybit instruments-info fetch failed: %s", exc)
        return self._funding_intervals

    def _norm_8h(self, raw_rate: float, symbol: str) -> float:
        interval_hrs = self._funding_intervals.get(symbol, 8.0)
        return raw_rate * (8.0 / interval_hrs) * 100.0

    async def fetch_all_market_snapshots(self, bases: list[str]) -> dict[str, VenueSnapshot]:
        t_req = self.client.get(f"{BYBIT_API}/v5/market/tickers", params={"category": "linear"})
        info_req = self._ensure_funding_intervals()
        r, _ = await asyncio.gather(t_req, info_req, return_exceptions=True)

        if not isinstance(r, httpx.Response) or r.status_code != 200:
            return {}
        payload = r.json()
        if payload.get("retCode") != 0:
            return {}
        tickers = {item["symbol"]: item for item in payload.get("result", {}).get("list", [])}

        out: dict[str, VenueSnapshot] = {}
        for base in bases:
            spec = get_spec(base)
            t = tickers.get(spec.bybit)
            if not t:
                continue
            mark_raw = float(t.get("markPrice") or 0)
            index_raw = float(t.get("indexPrice") or 0)
            if mark_raw <= 0:
                continue
            mark = mark_raw / spec.bybit_scale
            index = (index_raw / spec.bybit_scale) if index_raw > 0 else mark
            raw_funding = float(t.get("fundingRate") or 0)
            funding_8h_pct = self._norm_8h(raw_funding, spec.bybit)
            oi_usd = float(t.get("openInterestValue") or 0)
            vol_usd = float(t.get("turnover24h") or 0)
            basis_bps = ((mark - index) / index) * 10_000.0 if index > 0 else 0.0

            out[base] = VenueSnapshot(
                venue="bybit",
                symbol=spec.bybit,
                mark_price=mark,
                index_price=index,
                funding_rate_8h_pct=round(funding_8h_pct, 5),
                open_interest_usd=oi_usd,
                volume_24h_usd=vol_usd,
                basis_bps=round(basis_bps, 2),
            )
        return out

    async def fetch_klines(self, base: str, interval: str = "15m", limit: int = 200) -> list[CandleBar]:
        """Fallback klines from Bybit v5 linear market when Binance is unavailable or unlisted."""
        spec = get_spec(base)
        bb_iv = BYBIT_INTERVAL_MAP.get(interval, "15")
        r = await self.client.get(
            f"{BYBIT_API}/v5/market/kline",
            params={"category": "linear", "symbol": spec.bybit, "interval": bb_iv, "limit": min(limit, 1000)},
        )
        r.raise_for_status()
        payload = r.json()
        if payload.get("retCode") != 0:
            return []
        rows = list(reversed(payload.get("result", {}).get("list", [])))
        bars: list[CandleBar] = []
        for row in rows:
            o = float(row[1]) / spec.bybit_scale
            h = float(row[2]) / spec.bybit_scale
            l = float(row[3]) / spec.bybit_scale
            c = float(row[4]) / spec.bybit_scale
            turnover = float(row[6] or 0)
            # Approximate directional CVD impulse from candle close position within bar range
            rng = max(h - l, 1e-12)
            buy_share = max(0.2, min(0.8, 0.5 + 0.35 * ((c - o) / rng)))
            taker_buy_usd = turnover * buy_share
            delta_usd = (taker_buy_usd - (turnover - taker_buy_usd))
            bars.append(
                CandleBar(
                    time=int(int(row[0]) // 1000),
                    open=o,
                    high=h,
                    low=l,
                    close=c,
                    volume=turnover,
                    taker_buy_volume=taker_buy_usd,
                    cvd_delta=delta_usd,
                )
            )
        return bars

    async def fetch_orderbook(self, base: str, limit: int = 200) -> dict:
        spec = get_spec(base)
        r = await self.client.get(
            f"{BYBIT_API}/v5/market/orderbook",
            params={"category": "linear", "symbol": spec.bybit, "limit": min(limit, 200)},
        )
        r.raise_for_status()
        res = r.json().get("result", {})
        bids = [[float(p) / spec.bybit_scale, float(q) * spec.bybit_scale] for p, q in res.get("b", [])]
        asks = [[float(p) / spec.bybit_scale, float(q) * spec.bybit_scale] for p, q in res.get("a", [])]
        return {"bids": bids, "asks": asks}


async def stream_bybit_liquidations(
    bases: list[str],
    on_event: Callable[[LiveLiquidationEvent], Awaitable[None]],
    stop_event: asyncio.Event,
) -> None:
    """Subscribe to Bybit allLiquidation.<symbol> channels with application heartbeat."""
    args = [f"allLiquidation.{get_spec(b).bybit}" for b in bases]
    backoff = 1.0
    while not stop_event.is_set():
        hb_task: asyncio.Task | None = None
        try:
            async with websockets.connect(BYBIT_WS, ping_interval=None) as ws:
                backoff = 1.0
                for i in range(0, len(args), 10):
                    await ws.send(json.dumps({"op": "subscribe", "args": args[i : i + 10]}))
                logger.info("Connected to Bybit allLiquidation WebSocket (%d symbols)", len(args))

                async def _heartbeat() -> None:
                    while not stop_event.is_set():
                        await asyncio.sleep(20.0)
                        await ws.send(json.dumps({"op": "ping"}))

                hb_task = asyncio.create_task(_heartbeat())
                while not stop_event.is_set():
                    raw = await asyncio.wait_for(ws.recv(), timeout=60.0)
                    msg = json.loads(raw)
                    topic = msg.get("topic", "")
                    if not topic.startswith("allLiquidation."):
                        continue
                    items = msg.get("data", [])
                    if isinstance(items, dict):
                        items = [items]
                    for item in items:
                        sym = item.get("s") or topic.split(".", 1)[1]
                        base = base_from_venue_symbol(sym)
                        if not base:
                            continue
                        spec = get_spec(base)
                        price = float(item.get("p") or 0)
                        raw_qty = float(item.get("v") or 0)
                        notional = price * raw_qty
                        liq_side = parse_bybit_liq_side(item.get("S"))
                        ts = int(item.get("T") or msg.get("ts") or 0)
                        evt = LiveLiquidationEvent(
                            id=f"bb-{sym}-{ts}-{next(_liq_seq)}",
                            venue="bybit",
                            symbol=sym,
                            base=base,
                            side=liq_side,  # type: ignore[arg-type]
                            price=price / spec.bybit_scale,
                            qty=raw_qty * spec.bybit_scale,
                            notional_usd=round(notional, 2),
                            timestamp_ms=ts,
                            is_whale=notional >= 100_000.0,
                        )
                        await on_event(evt)
        except Exception as exc:
            if stop_event.is_set():
                break
            logger.warning("Bybit WS disconnected (%s), reconnecting in %.1fs", exc, backoff)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2.0, 30.0)
        finally:
            if hb_task:
                hb_task.cancel()
