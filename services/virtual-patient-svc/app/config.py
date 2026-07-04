from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Virtual Patient Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    LLM_PROVIDER: str = "openai"
    LLM_API_KEY: str = ""
    GLTF_DATA_DIR: str = "/data/gltf"

    # Redis (opcional — el servicio degrada si no está disponible)
    REDIS_URL: str = "redis://redis:6379/0"

    # Backends de voz. "fallback" = modo texto determinista sin modelos reales.
    STT_BACKEND: str = "fallback"
    TTS_BACKEND: str = "fallback"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
