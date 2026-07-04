from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Virtual Patient Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    LLM_PROVIDER: str = "openai"
    LLM_API_KEY: str = ""
    GLTF_DATA_DIR: str = "/data/gltf"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
