from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Recommendation Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    REDIS_URL: str = "redis://redis:6379/6"
    # Optional upstream for DKT gaps; service degrades gracefully if unreachable.
    ALGORITHM_SVC_URL: str = "http://algorithm-svc:8007"
    ALGORITHM_SVC_TIMEOUT: float = 2.0
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
