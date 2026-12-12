"""
/api/v1/auth — Authentication routes
JWT-based login, registration, token refresh.

User roles:
  citizen   — public registration (self-service)
  admin     — created by existing admin only
  responder — created by admin only, requires verification
  researcher — created by admin only
"""
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends, status
from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import (
    hash_password, verify_password, create_access_token,
    get_current_user_payload, require_admin,
)
from app.models.base import User, AuditLog

router = APIRouter(prefix="/auth", tags=["auth"])

ASSIGNABLE_ROLES = {"admin", "responder", "researcher"}


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    display_name: str = Field(..., min_length=2, max_length=100)

    model_config = {"str_strip_whitespace": True}


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class CreateUserRequest(BaseModel):
    """Admin-only: create admin, responder, or researcher accounts."""
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    display_name: str = Field(..., min_length=2, max_length=100)
    role: str = Field(..., pattern="^(admin|responder|researcher)$")

    model_config = {"str_strip_whitespace": True}


def _user_response(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "display_name": user.display_name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat(),
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
    }


# ---------------------------------------------------------------------------
# Public — citizen self-registration
# ---------------------------------------------------------------------------
@router.post("/register", status_code=201)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """
    Public citizen registration. Creates a 'citizen' role account.
    Admin / responder / researcher accounts must be created by an existing admin.
    """
    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        display_name=payload.display_name,
        role="citizen",
        is_active=True,
    )
    db.add(user)
    await db.flush()

    return {
        "access_token": create_access_token(user.id, user.role),
        "token_type": "bearer",
        "user": _user_response(user),
    }


# ---------------------------------------------------------------------------
# Public — login
# ---------------------------------------------------------------------------
@router.post("/login")
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()

    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is inactive.")

    user.last_login_at = datetime.utcnow()
    access_token = create_access_token(user.id, user.role)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": _user_response(user),
    }


# ---------------------------------------------------------------------------
# Authenticated — get own profile
# ---------------------------------------------------------------------------
@router.get("/me")
async def get_me(
    db: AsyncSession = Depends(get_db),
    payload: dict = Depends(get_current_user_payload),
):
    result = await db.execute(select(User).where(User.id == payload["sub"]))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    return _user_response(user)


# ---------------------------------------------------------------------------
# Admin — create privileged accounts
# ---------------------------------------------------------------------------
@router.post("/admin/create-user", status_code=201)
async def create_privileged_user(
    payload: CreateUserRequest,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    """
    Admin-only endpoint to create admin, responder, or researcher accounts.
    Citizens self-register via /auth/register.
    """
    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        display_name=payload.display_name,
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    await db.flush()

    db.add(AuditLog(
        actor_id=actor["sub"],
        action="create_user",
        resource_type="user",
        resource_id=user.id,
        details={"role": payload.role, "email": payload.email},
    ))

    return {"message": f"User created with role '{payload.role}'.", "user": _user_response(user)}


@router.get("/admin/users")
async def list_users(
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    """List all users (admin only)."""
    result = await db.execute(select(User).order_by(User.created_at.desc()))
    users = result.scalars().all()
    return {"users": [_user_response(u) for u in users], "count": len(users)}


@router.patch("/admin/users/{user_id}/deactivate")
async def deactivate_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    """Deactivate a user account (admin only). Does not delete."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == actor["sub"]:
        raise HTTPException(status_code=422, detail="You cannot deactivate your own account.")

    user.is_active = False
    user.updated_at = datetime.utcnow()
    db.add(AuditLog(
        actor_id=actor["sub"],
        action="deactivate_user",
        resource_type="user",
        resource_id=user_id,
    ))
    return {"message": "User deactivated.", "user": _user_response(user)}
