from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "postgresql+psycopg://waste:waste@localhost:5432/waste"
    cors_origins: str = "http://localhost:5173"
    demo_mode: bool = False
    llm_provider: str = "openai"
    llm_model: str = ""
    llm_api_key: SecretStr = SecretStr("")
    iot_device_token: SecretStr = SecretStr("")


@lru_cache
def get_settings() -> Settings:
    return Settings()
