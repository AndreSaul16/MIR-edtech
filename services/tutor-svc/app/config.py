from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Tutor Service"

    # Persistence
    DATABASE_URL: str = "postgresql+asyncpg://mir:mirpass@postgres:5432/mir"
    REDIS_URL: str = "redis://redis:6379/6"

    # Orchestration / RAG
    RAG_TOP_K: int = 10
    RRF_K: int = 60
    NLI_THRESHOLD: float = 0.7
    NLI_MAX_RETRIES: int = 2

    # Embeddings: "hash" (deterministic fallback) | "hf" (BioBERT via sentence-transformers)
    EMBEDDINGS_BACKEND: str = "hash"
    EMBEDDING_DIM: int = 768
    HF_EMBEDDING_MODEL: str = "pritamdeka/S-BioBert-snli-multinli-stsb"
    # Almacén/recuperación vectorial: "memory" (coseno en Python, dev/test) o
    # "pgvector" (búsqueda coseno real en PostgreSQL con la extensión pgvector).
    VECTOR_BACKEND: str = "memory"

    # LLM: "auto" resolves to first real provider with a key, else "echo" fallback.
    # Explicit values: openai | anthropic | google | echo
    LLM_PROVIDER: str = "auto"
    OPENAI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o"
    ANTHROPIC_MODEL: str = "claude-3-5-sonnet-latest"
    GOOGLE_MODEL: str = "gemini-1.5-pro"

    # NLI real model (only used if transformers + torch are installed)
    NLI_BACKEND: str = "heuristic"  # heuristic | hf
    NLI_MODEL: str = "MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
