"""OKX v5 Perpetual Swap async REST + live liquidation WebSocket adapter."""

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

OKX_API = "https://www.okx.com"
OKX_WS = "wss://ws.okx.com:8443/ws/v5/public"


class OkxSwapClient:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client

    async def fetch_contract_multipliers(self) -> dict[str, float]:
        """Fetch exact contract size (ctVal in base coin) for SWAP instruments."""
        try:
            r = await self.client.get(f"{OKX_API}/api/v5/public/instruments", params={"instType": "SWAP"})
            if r.status_code != 200:
                return {}
            return {
                x["instId"]: float(x.get("ctVal") or 1.0)
                for x in r.json().get("data", [])
                if x.get("instId", "").endswith("-USDT-SWAP")
            }
        except Exception:
            return {}

    async def fetch_all_market_snapshots(self, bases: list[str]) -> dict[str, VenueSnapshot]:
        t_req = self.client.get(f"{OKX_API}/api/v5/market/tickers", params={"instType": "SWAP"})
        oi_req = self.client.get(f"{OKX_API}/api/v5/public/open-interest", params={"instType": "SWAP"})
        t_res, oi_res = await asyncio.gather(t_req, oi_req, return_exceptions=True)

        tickers: dict[str, dict] = {}
        ois: dict[str, dict] = {}
        if isinstance(t_res, httpx.Response) and t_res.status_code == 200:
            tickers = {x["instId"]: x for x in t_res.json().get("data", [])}
        if isinstance(oi_res, httpx.Response) and oi_res.status_code == 200:
            ois = {x["instId"]: x for x in oi_res.json().get("data", [])}

        # Fetch funding rates concurrently for tracked bases that exist in tickers
        async def _get_funding(base: str) -> tuple[str, float | None]:
            spec = get_spec(base)
            if spec.okx not in tickers:
                return base, None
            try:
                r = await self.client.get(
                    f"{OKX_API}/api/v5/public/funding-rate",
                    params={"instId": spec.okx},
                )
                if r.status_code == 200:
                    data = r.json().get("data", [])
                    if data:
                        return base, float(data[0].get("fundingRate") or 0) * 100.0
            except Exception:
                pass
            return base, None

        funding_results = await asyncio.gather(*[_get_funding(b) for b in bases])
        funding_map = dict(funding_results)

        out: dict[str, VenueSnapshot] = {}
        for base in bases:
            spec = get_spec(base)
            t = tickers.get(spec.okx)
            if not t:
                continue
            last_px = float(t.get("last") or 0)
            if last_px <= 0:
                continue
            oi_item = ois.get(spec.okx, {})
            oi_ccy = float(oi_item.get("oiCcy") or 0)  # Base coin OI
            oi_usd = oi_ccy * last_px
            vol_usd = float(t.get("volCcy24h") or 0) * last_px
            funding_pct = funding_map.get(base)
            if funding_pct is None:
                funding_pct = 0.0

            out[base] = VenueSnapshot(
                venue="okx",
                symbol=spec.okx,
                mark_price=last_px / spec.okx_scale,
                index_price=last_px / spec.okx_scale,
                funding_rate_8h_pct=round(funding_pct, 5),
                open_interest_usd=oi_usd,
                volume_24h_usd=vol_usd,
                basis_bps=0.0,
            )
        return out


async def stream_okx_liquidations(
    on_event: Callable[[LiveLiquidationEvent], Awaitable[None]],
    stop_event: asyncio.Event,
    ct_multipliers: dict[str, float] | None = None,
) -> None:
    """Subscribe to OKX public SWAP liquidation-orders stream."""
    backoff = 1.0
    while not stop_event.is_set():
        try:
            async with websockets.connect(OKX_WS, ping_interval=20, ping_timeout=20) as ws:
                backoff = 1.0
                await ws.send(
                    json.dumps(
                        {
                            "op": "subscribe",
                            "args": [{"channel": "liquidation-orders", "instType": "SWAP"}],
                        }
                    )
                )
                logger.info("Connected to OKX liquidation-orders WebSocket")
                async for raw in ws:
                    if stop_event.is_set():
                        break
                    msg = json.loads(raw)
                    for block in msg.get("data", []):
                        inst_id = block.get("instId", "")
                        if not inst_id.endswith("-USDT-SWAP"):
                            continue
                        base = base_from_venue_symbol(inst_id)
                        if not base:
                            continue
                        for d in block.get("details", []):
                            px = float(d.get("bkPx") or 0)
                            sz = float(d.get("sz") or 0)
                            pos_side = d.get("posSide", "")
                            side_raw = d.get("side", "")
                            # In OKX SWAP: if posSide == 'short' or (posSide == 'net' and side == 'buy'), short was liquidated
                            is_short = pos_side == "short" or (pos_side == "net" and side_raw == "buy")
                            liq_side = "SHORT_LIQ" if is_short else "LONG_LIQ"
                            ts = int(d.get("ts") or 0)
                            ct_mult = (ct_multipliers or {}).get(inst_id, {"BTC-USDT-SWAP": 0.01, "ETH-USDT-SWAP": 0.1}.get(inst_id, 1.0))
                            notional = px * sz * ct_mult
                            if notional <= 0:
                                continue
                            evt = LiveLiquidationEvent(
                                id=f"okx-{inst_id}-{ts}-{notional:.0f}",
                                venue="okx",
                                symbol=inst_id,
                                base=base,
                                side=liq_side,
                                price=px,
                                qty=sz * ct_mult,
                                notional_usd=round(notional, 2),
                                timestamp_ms=ts,
                                is_whale=notional >= 100_000.0,
                            )
                            await on_event(evt)
        except Exception as exc:
            if stop_event.is_set():
                break
            logger.warning("OKX WS disconnected (%s), reconnecting in %.1fs", exc, backoff)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2.0, 30.0)
