from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Media Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    REDIS_URL: str = "redis://redis:6379/7"
    # Base URL usada por el backend de storage local/fake (dev/test).
    MEDIA_BASE_URL: str = "http://localhost:8018/local-storage"
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
