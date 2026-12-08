from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "postgresql+psycopg://waste:waste@localhost:5432/waste"
    cors_origins: str = "http://localhost:5173"
    demo_mode: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
