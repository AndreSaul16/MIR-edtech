from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR NLI Service"
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    MAX_INPUT_LENGTH: int = 2000
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
