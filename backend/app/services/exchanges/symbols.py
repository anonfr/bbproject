"""Cross-exchange perpetual symbol and unit-scale normalization."""

from dataclasses import dataclass


@dataclass(frozen=True)
class VenueSymbolSpec:
    binance: str
    bybit: str
    okx: str
    hyperliquid: str
    binance_scale: float = 1.0
    bybit_scale: float = 1.0
    okx_scale: float = 1.0
    hl_scale: float = 1.0


SPECIAL_SPECS: dict[str, VenueSymbolSpec] = {
    "PEPE": VenueSymbolSpec(
        binance="1000PEPEUSDT",
        bybit="1000PEPEUSDT",
        okx="PEPE-USDT-SWAP",
        hyperliquid="kPEPE",
        binance_scale=1000.0,
        bybit_scale=1000.0,
        okx_scale=1.0,
        hl_scale=1000.0,
    ),
    "BONK": VenueSymbolSpec(
        binance="1000BONKUSDT",
        bybit="1000BONKUSDT",
        okx="BONK-USDT-SWAP",
        hyperliquid="kBONK",
        binance_scale=1000.0,
        bybit_scale=1000.0,
        okx_scale=1.0,
        hl_scale=1000.0,
    ),
    "FLOKI": VenueSymbolSpec(
        binance="1000FLOKIUSDT",
        bybit="1000FLOKIUSDT",
        okx="FLOKI-USDT-SWAP",
        hyperliquid="kFLOKI",
        binance_scale=1000.0,
        bybit_scale=1000.0,
        okx_scale=1.0,
        hl_scale=1000.0,
    ),
    "SHIB": VenueSymbolSpec(
        binance="1000SHIBUSDT",
        bybit="SHIB1000USDT",
        okx="SHIB-USDT-SWAP",
        hyperliquid="kSHIB",
        binance_scale=1000.0,
        bybit_scale=1000.0,
        okx_scale=1.0,
        hl_scale=1000.0,
    ),
}


def get_spec(base: str) -> VenueSymbolSpec:
    b = base.upper().replace("USDT", "").replace("-SWAP", "")
    if b in SPECIAL_SPECS:
        return SPECIAL_SPECS[b]
    return VenueSymbolSpec(
        binance=f"{b}USDT",
        bybit=f"{b}USDT",
        okx=f"{b}-USDT-SWAP",
        hyperliquid=b,
    )


def base_from_venue_symbol(raw_symbol: str) -> str | None:
    s = raw_symbol.upper()
    alias_map = {
        "1000PEPEUSDT": "PEPE",
        "PEPE-USDT-SWAP": "PEPE",
        "PEPEUSDT": "PEPE",
        "KPEPE": "PEPE",
        "1000BONKUSDT": "BONK",
        "BONK-USDT-SWAP": "BONK",
        "BONKUSDT": "BONK",
        "KBONK": "BONK",
        "1000FLOKIUSDT": "FLOKI",
        "FLOKI-USDT-SWAP": "FLOKI",
        "FLOKIUSDT": "FLOKI",
        "KFLOKI": "FLOKI",
        "1000SHIBUSDT": "SHIB",
        "SHIB1000USDT": "SHIB",
        "SHIB-USDT-SWAP": "SHIB",
        "SHIBUSDT": "SHIB",
        "KSHIB": "SHIB",
    }
    if s in alias_map:
        return alias_map[s]
    if s.endswith("-USDT-SWAP"):
        return s.removesuffix("-USDT-SWAP")
    if s.endswith("USDT"):
        return s.removesuffix("USDT")
    return s
