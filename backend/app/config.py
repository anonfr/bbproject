"""Configuration and tracked derivatives universe."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "SqueezeRadar AI"
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"]

    # Optional LLM provider keys (system runs full deterministic quant reasoning if unset)
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"

    # Polling and caching intervals (sized to stay safely inside exchange rate limits)
    scanner_refresh_seconds: int = 45
    http_timeout_seconds: float = 8.0

    # Top 24 liquid perpetuals across majors, L1/L2, DeFi, AI, and memes
    universe: list[str] = [
        "BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "SUI", "AVAX",
        "LINK", "ADA", "NEAR", "APT", "ARB", "INJ", "TIA", "WIF",
        "PEPE", "ENA", "ONDO", "JUP", "RENDER", "TAO", "PENDLE", "AAVE",
    ]


settings = Settings()
