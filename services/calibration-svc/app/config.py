from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Calibration Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    REDIS_URL: str = "redis://redis:6379/8"
    # State-promotion thresholds (ADR-009) and drift threshold.
    PROVISIONAL_MIN_RESPONSES: int = 50
    CALIBRATED_MIN_RESPONSES: int = 200
    DRIFT_B_THRESHOLD: float = 1.0
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
