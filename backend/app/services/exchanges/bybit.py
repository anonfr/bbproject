"""Bybit v5 Linear Perpetuals async REST + live liquidation WebSocket adapter."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Callable, Awaitable

import httpx
import websockets

from app.models.schemas import LiveLiquidationEvent, VenueSnapshot
from app.services.exchanges.symbols import base_from_venue_symbol, get_spec

logger = logging.getLogger(__name__)

BYBIT_API = "https://api.bybit.com"
BYBIT_WS = "wss://stream.bybit.com/v5/public/linear"


class BybitLinearClient:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client

    async def fetch_all_market_snapshots(self, bases: list[str]) -> dict[str, VenueSnapshot]:
        r = await self.client.get(f"{BYBIT_API}/v5/market/tickers", params={"category": "linear"})
        if r.status_code != 200:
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
            funding_8h_pct = float(t.get("fundingRate") or 0) * 100.0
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

    async def fetch_account_ratio(self, base: str, period: str = "15min", limit: int = 24) -> list[dict]:
        spec = get_spec(base)
        r = await self.client.get(
            f"{BYBIT_API}/v5/market/account-ratio",
            params={"category": "linear", "symbol": spec.bybit, "period": period, "limit": limit},
        )
        if r.status_code != 200:
            return []
        data = r.json()
        if data.get("retCode") != 0:
            return []
        return data.get("result", {}).get("list", [])


async def stream_bybit_liquidations(
    bases: list[str],
    on_event: Callable[[LiveLiquidationEvent], Awaitable[None]],
    stop_event: asyncio.Event,
) -> None:
    """Subscribe to Bybit allLiquidation.<symbol> channels."""
    args = [f"allLiquidation.{get_spec(b).bybit}" for b in bases]
    backoff = 1.0
    while not stop_event.is_set():
        try:
            async with websockets.connect(BYBIT_WS, ping_interval=20, ping_timeout=20) as ws:
                backoff = 1.0
                # Subscribe in batches of 10
                for i in range(0, len(args), 10):
                    await ws.send(json.dumps({"op": "subscribe", "args": args[i : i + 10]}))
                logger.info("Connected to Bybit allLiquidation WebSocket (%d symbols)", len(args))
                async for raw in ws:
                    if stop_event.is_set():
                        break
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
                        qty = float(item.get("v") or 0)
                        notional = price * qty
                        # Bybit allLiquidation S: "Buy" = long liquidated (or short? Note: on Bybit v5 S='Buy' means taker side was Buy -> short liq; S='Sell' -> long liq)
                        # Wait: Bybit v5 allLiquidation `S` is the position side or order side:
                        # In Bybit v5 docs: S="Buy" means a Buy liquidation order (short position liquidated), S="Sell" means Sell order (long liquidated).
                        liq_side = "SHORT_LIQ" if item.get("S") == "Buy" else "LONG_LIQ"
                        ts = int(item.get("T") or msg.get("ts") or 0)
                        evt = LiveLiquidationEvent(
                            id=f"bb-{sym}-{ts}-{notional:.0f}",
                            venue="bybit",
                            symbol=sym,
                            base=base,
                            side=liq_side,
                            price=price / spec.bybit_scale,
                            qty=qty,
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
