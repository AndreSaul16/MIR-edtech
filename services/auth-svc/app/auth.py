from datetime import datetime, timedelta, timezone
from jose import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.backends import default_backend
import base64
import hashlib
from typing import Dict, Any

from app.config import settings

# Inicializar el hasheador Argon2id con parámetros recomendados por OWASP
ph = PasswordHasher(
    time_cost=3,      # Número de iteraciones
    memory_cost=65536, # 64MB de memoria
    parallelism=4      # Número de hilos paralelos
)

def hash_password(password: str) -> str:
    """Hashea una contraseña usando Argon2id."""
    return ph.hash(password)

def verify_password(hashed_password: str, password: str) -> bool:
    """Verifica una contraseña contra su hash Argon2id."""
    try:
        return ph.verify(hashed_password, password)
    except VerifyMismatchError:
        return False

def get_key_id(public_key_pem: str) -> str:
    """Genera un Key ID (kid) único y determinista basado en el hash SHA-256 de la clave pública."""
    sha256_hash = hashlib.sha256(public_key_pem.encode('utf-8')).hexdigest()
    return sha256_hash[:16]

def create_access_token(data: dict) -> str:
    """Genera un JWT firmado con la clave privada RS256."""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({
        "exp": expire,
        "iss": "mir-auth-svc",
        "aud": "mir-apps"
    })
    
    # Obtener el kid para incluirlo en la cabecera del token
    kid = get_key_id(settings.JWT_PUBLIC_KEY_PEM)
    
    headers = {
        "kid": kid
    }
    
    encoded_jwt = jwt.encode(
        to_encode,
        settings.JWT_PRIVATE_KEY_PEM,
        algorithm=settings.JWT_ALGORITHM,
        headers=headers
    )
    return encoded_jwt

def get_jwk_parameters() -> Dict[str, Any]:
    """Extrae los parámetros 'n' (módulo) y 'e' (exponente) de la clave pública RSA en formato Base64URL."""
    # Cargar la clave pública usando cryptography
    public_key = serialization.load_pem_public_key(
        settings.JWT_PUBLIC_KEY_PEM.encode('utf-8'),
        backend=default_backend()
    )
    
    # Obtener números públicos RSA
    numbers = public_key.public_numbers()
    
    # Convertir enteros a bytes y luego codificar en Base64URL sin relleno (padding)
    def to_base64url(val: int) -> str:
        # Calcular el número de bytes necesarios
        byte_len = (val.bit_length() + 7) // 8
        val_bytes = val.to_bytes(byte_len, byteorder='big')
        return base64.urlsafe_b64encode(val_bytes).decode('utf-8').rstrip('=')
    
    n_b64 = to_base64url(numbers.n)
    e_b64 = to_base64url(numbers.e)
    
    kid = get_key_id(settings.JWT_PUBLIC_KEY_PEM)
    
    return {
        "kty": "RSA",
        "alg": "RS256",
        "use": "sig",
        "kid": kid,
        "n": n_b64,
        "e": e_b64
    }
