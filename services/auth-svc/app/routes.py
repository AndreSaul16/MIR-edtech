from fastapi import APIRouter, HTTPException, Depends, status
import asyncpg
from datetime import datetime
from uuid import uuid4

from app.schemas import UserRegister, UserLogin, UserResponse, Token, JWKSet, JWKKey
from app.auth import hash_password, verify_password, create_access_token, get_jwk_parameters
from app.config import settings

router = APIRouter()

# Dependencia para obtener una conexión a la base de datos
async def get_db_connection():
    conn = await asyncpg.connect(settings.DATABASE_URL)
    try:
        yield conn
    finally:
        await conn.close()

@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserRegister, db: asyncpg.Connection = Depends(get_db_connection)):
    # Verificar si el usuario ya existe
    existing_user = await db.fetchrow("SELECT id FROM users WHERE email = $1", user_in.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El correo electrónico ya está registrado."
        )
    
    # Hashear contraseña
    hashed_pass = hash_password(user_in.password)
    user_id = uuid4() # Generar UUID para el nuevo usuario
    
    # Insertar en la base de datos
    query = """
        INSERT INTO users (id, email, password_hash, display_name, role, exam_target_date, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id, email, display_name, role, exam_target_date, created_at
    """
    
    now = datetime.utcnow()
    try:
        row = await db.fetchrow(
            query,
            user_id,
            user_in.email,
            hashed_pass,
            user_in.display_name,
            "student", # Rol por defecto
            user_in.exam_target_date,
            now,
            now
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error al registrar el usuario: {str(e)}"
        )
        
    return dict(row)

@router.post("/login", response_model=Token)
async def login(credentials: UserLogin, db: asyncpg.Connection = Depends(get_db_connection)):
    # Buscar usuario por email
    user = await db.fetchrow(
        "SELECT id, email, password_hash, display_name, role FROM users WHERE email = $1 AND deleted_at IS NULL",
        credentials.email
    )
    
    if not user or not verify_password(user["password_hash"], credentials.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales incorrectas."
        )
    
    # Generar token JWT
    token_data = {
        "sub": str(user["id"]),
        "email": user["email"],
        "display_name": user["display_name"],
        "role": user["role"]
    }
    
    access_token = create_access_token(token_data)
    
    return Token(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )

@router.get("/.well-known/jwks.json", response_model=JWKSet)
async def get_jwks():
    """Expone la clave pública en formato JWKS para que otros microservicios y el BFF validen los JWTs de forma descentralizada."""
    jwk_params = get_jwk_parameters()
    key = JWKKey(
        kid=jwk_params["kid"],
        n=jwk_params["n"],
        e=jwk_params["e"]
    )
    return JWKSet(keys=[key])
