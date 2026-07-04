from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Content Service"
    STORAGE_BACKEND: str = "local"  # local, s3, gcs
    UPLOAD_DIR: str = "/data/uploads"
    MAX_UPLOAD_SIZE_MB: int = 100
    CDN_BASE_URL: str = "https://cdn.mir.education"
    ALLOWED_TYPES: list[str] = ["image/png", "image/jpeg", "image/gif", "image/svg+xml", "video/mp4", "model/gltf+json", "model/gltf-binary", "application/octet-stream"]
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
