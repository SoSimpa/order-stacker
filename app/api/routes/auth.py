from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, EmailStr
from typing import Optional
import uuid
from datetime import datetime, timezone, timedelta

from app.db.session import get_db
from app.db.models import User, MailAccount
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
    encrypt_token,
)
from app.services.oauth_google import (
    generate_pkce,
    generate_state,
    get_authorization_url,
    exchange_code_for_tokens,
)
from app.core.config import settings

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


@router.post("/register", response_model=TokenResponse)
async def register(data: RegisterRequest, db: AsyncSession = Depends(get_db)):
    user = User(email=data.email, hashed_password=hash_password(data.password))
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token_data = {"sub": str(user.id)}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
    )


@router.post("/login", response_model=TokenResponse)
async def login(data: LoginRequest, db: AsyncSession = Depends(get_db)):
    from sqlalchemy import select
    result = await db.execute(select(User).where(User.email == data.email))
    user = result.scalar_one_or_none()
    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token_data = {"sub": str(user.id)}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
    )


# In-memory state store for demo; use Redis in production
_oauth_states: dict[str, dict] = {}


@router.get("/google/login")
async def google_login():
    state = generate_state()
    code_verifier, code_challenge = generate_pkce()
    _oauth_states[state] = {"code_verifier": code_verifier, "created": datetime.now(timezone.utc)}
    url = get_authorization_url(state, code_challenge)
    return RedirectResponse(url)


@router.get("/google/callback")
async def google_callback(code: str, state: str, db: AsyncSession = Depends(get_db)):
    stored = _oauth_states.pop(state, None)
    if not stored:
        raise HTTPException(status_code=400, detail="Invalid or expired state")

    tokens = await exchange_code_for_tokens(code, stored["code_verifier"])
    access = tokens["access_token"]
    refresh = tokens.get("refresh_token")
    expires_in = tokens.get("expires_in", 3600)

    # For demo, create or link to a user; in real app use authenticated user
    email_address = "user@example.com"  # extract from id_token in real impl
    user = User(email=email_address, hashed_password=hash_password("oauth-placeholder"))
    db.add(user)
    await db.flush()

    mail_account = MailAccount(
        user_id=user.id,
        email_address=email_address,
        encrypted_access_token=encrypt_token(access),
        encrypted_refresh_token=encrypt_token(refresh) if refresh else None,
        token_expires_at=datetime.now(timezone.utc) + timedelta(seconds=expires_in),
    )
    db.add(mail_account)
    await db.commit()

    # Return tokens for the local user
    token_data = {"sub": str(user.id)}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
    )
