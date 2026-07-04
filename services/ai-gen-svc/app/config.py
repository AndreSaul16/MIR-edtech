from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR AI Generation Service"
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"

    # Capa LLM abstracta (env-driven). "auto" elige el primer proveedor real con
    # clave; si no hay ninguno, cae al generador determinista por plantilla.
    LLM_PROVIDER: str = "auto"  # auto | openai | anthropic | google | template
    OPENAI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o"
    ANTHROPIC_MODEL: str = "claude-3-5-sonnet-latest"
    GOOGLE_MODEL: str = "gemini-1.5-pro"

    # Generación
    COD_PASSES: int = 3          # pasadas Chain of Density
    MAX_COUNT: int = 5           # máximo de casos por petición
    DEFAULT_NUM_OPTIONS: int = 4

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
