from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR WebXR Service"
    XR_ASSETS_DIR: str = "/data/xr-assets"
    MAX_CONCURRENT_XR_SESSIONS: int = 50
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
