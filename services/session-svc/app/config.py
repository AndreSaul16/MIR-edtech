from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Session Service"
    MONGODB_URL: str = "mongodb://mongodb:27017"
    DATABASE_NAME: str = "mir_sessions_db"
    REDIS_URL: str = "redis://redis:6379/0"
    
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
