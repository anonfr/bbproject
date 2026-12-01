"""FastAPI REST + WebSocket API routes."""

from __future__ import annotations

import asyncio
from fastapi import APIRouter, Body, HTTPException, Query, Request, WebSocket, WebSocketDisconnect

from app.models.schemas import (
    AiStrategistThesis,
    AnalyzeRequest,
    AssetDetailResponse,
    EventBacktestResult,
    LiveLiquidationEvent,
    ScannerRow,
)

router = APIRouter(prefix="/api")


@router.get("/health")
async def health(request: Request) -> dict:
    agg = request.app.state.aggregator
    return {
        "status": "ok",
        "assets_tracked": len(agg.scanner_rows),
        "live_liquidations_buffered": len(agg.liq_buffer),
        "last_refresh_ts": agg.last_refresh_ts,
    }


@router.get("/scanner", response_model=list[ScannerRow])
async def get_scanner(request: Request, refresh: bool = False) -> list[ScannerRow]:
    agg = request.app.state.aggregator
    if refresh or not agg.scanner_rows:
        return await agg.refresh_scanner()
    return agg.scanner_rows


@router.get("/liquidations", response_model=list[LiveLiquidationEvent])
async def get_recent_liquidations(
    request: Request, base: str | None = None, limit: int = 80
) -> list[LiveLiquidationEvent]:
    agg = request.app.state.aggregator
    items = list(agg.liq_buffer)
    if base:
        b = base.upper().replace("USDT", "")
        items = [e for e in items if e.base == b]
    return items[:limit]


@router.get("/asset/{base}", response_model=AssetDetailResponse)
async def get_asset_detail(
    request: Request,
    base: str,
    interval: str = Query("15m", pattern="^(15m|1h|4h|1d)$"),
) -> AssetDetailResponse:
    agg = request.app.state.aggregator
    try:
        return await agg.get_asset_detail(base, interval=interval)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/backtest/{base}", response_model=EventBacktestResult)
async def get_event_backtest(
    request: Request,
    base: str,
    direction: str = Query("SHORT_SQUEEZE", pattern="^(SHORT_SQUEEZE|LONG_SQUEEZE)$"),
    threshold: float = Query(40.0, ge=20.0, le=85.0),
    lookback_days: int = Query(20, ge=7, le=20),
) -> EventBacktestResult:
    agg = request.app.state.aggregator
    try:
        return await agg.run_backtest(
            base, direction=direction, score_threshold=threshold, lookback_days=lookback_days
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/analyze/{base}", response_model=AiStrategistThesis)
async def analyze_asset(
    request: Request,
    base: str,
    direction: str | None = Query(None, pattern="^(SHORT_SQUEEZE|LONG_SQUEEZE)$"),
    threshold: float = Query(40.0, ge=20.0, le=85.0),
    force: bool = Query(False),
    body: AnalyzeRequest | None = Body(default=None),
) -> AiStrategistThesis:
    agg = request.app.state.aggregator
    cfg = body or AnalyzeRequest()
    try:
        if hasattr(agg, "analyze_asset"):
            return await agg.analyze_asset(
                base,
                direction=direction,
                threshold=threshold,
                force=force,
                provider=cfg.provider,
                model=cfg.model,
                api_key=cfg.api_key,
                ollama_base_url=cfg.ollama_base_url,
            )
        # Compatibility path for test doubles implementing get_asset_detail + run_backtest
        from app.services.ai.strategist import generate_ai_thesis

        detail = await agg.get_asset_detail(base, interval="15m")
        bt_dir = direction or (
            "SHORT_SQUEEZE" if detail.short_squeeze_score >= detail.long_squeeze_score else "LONG_SQUEEZE"
        )
        backtest = await agg.run_backtest(base, direction=bt_dir, score_threshold=threshold, lookback_days=20)
        return await generate_ai_thesis(detail, backtest)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.websocket("/ws/live")
async def live_stream(websocket: WebSocket) -> None:
    await websocket.accept()
    agg = websocket.app.state.aggregator
    q: asyncio.Queue = asyncio.Queue(maxsize=100)
    agg.ws_subscribers.add(q)
    try:
        await websocket.send_json(
            {
                "type": "init",
                "scanner": [r.model_dump() for r in agg.scanner_rows],
                "liquidations": [e.model_dump() for e in list(agg.liq_buffer)[:50]],
                "updated_at": agg.last_refresh_ts,
            }
        )
        while True:
            msg = await q.get()
            await websocket.send_json(msg)
    except WebSocketDisconnect:
        pass
    finally:
        agg.ws_subscribers.discard(q)
