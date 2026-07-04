from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Billing Service"
    STRIPE_SECRET_KEY: str = "sk_test_placeholder"
    STRIPE_WEBHOOK_SECRET: str = "whsec_placeholder"
    STRIPE_PRICE_ID: str = "price_placeholder"
    FREE_TIER_LIMIT_QUESTIONS: int = 50
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    REDIS_URL: str = "redis://redis:6379/6"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
