from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Wearables Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    FATIGUE_THRESHOLD_HRV: float = 30.0
    FATIGUE_THRESHOLD_STRESS: float = 70.0
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
