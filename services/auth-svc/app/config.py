from pydantic_settings import BaseSettings, SettingsConfigDict
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization
from typing import Optional
import os

class Settings(BaseSettings):
    PROJECT_NAME: str = "MIR Auth Service"
    DATABASE_URL: str = "postgresql+asyncpg://postgres:development_password@postgres:5432/mir_db"
    JWT_ALGORITHM: str = "RS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    
    # Claves de firma RS256 en formato PEM (si no se proveen, se generan unas automáticamente para dev)
    JWT_PRIVATE_KEY_PEM: Optional[str] = None
    JWT_PUBLIC_KEY_PEM: Optional[str] = None
    
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def ASYNCPG_DSN(self) -> str:
        """DSN nativo para asyncpg.connect().

        DATABASE_URL suele venir con el dialecto de SQLAlchemy
        (``postgresql+asyncpg://``). asyncpg.connect() no acepta el sufijo
        ``+asyncpg``/``+psycopg`` en el esquema, así que lo normalizamos.
        """
        dsn = self.DATABASE_URL
        for prefix in ("postgresql+asyncpg://", "postgresql+psycopg://", "postgres+asyncpg://"):
            if dsn.startswith(prefix):
                return "postgresql://" + dsn[len(prefix):]
        return dsn

settings = Settings()

# Generar claves de prueba en memoria si no están configuradas
if not settings.JWT_PRIVATE_KEY_PEM or not settings.JWT_PUBLIC_KEY_PEM:
    # Generar un par de claves RSA de 2048 bits para desarrollo local
    private_key = rsa.generate_private_key(
        public_exponent=65537,
        key_size=2048
    )
    
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption()
    ).decode('utf-8')
    
    public_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode('utf-8')
    
    settings.JWT_PRIVATE_KEY_PEM = private_pem
    settings.JWT_PUBLIC_KEY_PEM = public_pem
