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
    if s in ("1000PEPEUSDT", "PEPE-USDT-SWAP", "PEPEUSDT", "KPEPE"):
        return "PEPE"
    if s.endswith("-USDT-SWAP"):
        return s.removesuffix("-USDT-SWAP")
    if s.endswith("USDT"):
        return s.removesuffix("USDT")
    return s
