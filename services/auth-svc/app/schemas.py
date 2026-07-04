from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import date, datetime
from uuid import UUID

class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, description="La contraseña debe tener al menos 8 caracteres")
    display_name: str = Field(..., min_length=2, max_length=100)
    exam_target_date: Optional[date] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    display_name: str
    role: str
    exam_target_date: Optional[date] = None
    created_at: datetime

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int

# Estructuras para JWKS (JSON Web Key Set)
class JWKKey(BaseModel):
    kty: str = "RSA"
    alg: str = "RS256"
    use: str = "sig"
    kid: str # Key ID
    n: str   # Modulus (Base64URL encoded)
    e: str   # Exponent (Base64URL encoded)

class JWKSet(BaseModel):
    keys: List[JWKKey]
