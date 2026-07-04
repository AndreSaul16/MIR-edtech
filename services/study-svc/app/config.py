from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Study Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    REDIS_URL: str = "redis://redis:6379/5"
    # Canal Redis donde se publican los eventos de estudio (configurable).
    STUDY_EVENTS_CHANNEL: str = "study.answer_recorded"
    # URL del algorithm-svc que este servicio consume vía HTTP.
    ALGORITHM_SVC_URL: str = "http://algorithm-svc:8004"
    ALGORITHM_TIMEOUT_SECONDS: float = 5.0
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
