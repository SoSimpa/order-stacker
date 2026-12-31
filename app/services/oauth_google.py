import secrets
import base64
import hashlib
from urllib.parse import urlencode
import httpx
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
from app.core.config import settings
from app.core.security import encrypt_token, decrypt_token
from app.db.models import MailAccount
from sqlalchemy.ext.asyncio import AsyncSession


GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
SCOPES = ["https://mail.google.com/"]


def generate_pkce() -> tuple[str, str]:
    """Generate code_verifier and code_challenge for PKCE."""
    code_verifier = secrets.token_urlsafe(64)
    code_challenge = base64.urlsafe_b64encode(
        hashlib.sha256(code_verifier.encode()).digest()
    ).rstrip(b"=").decode()
    return code_verifier, code_challenge


def generate_state() -> str:
    return secrets.token_urlsafe(32)


def get_authorization_url(state: str, code_challenge: str) -> str:
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_code_for_tokens(code: str, code_verifier: str) -> Dict[str, Any]:
    async with httpx.AsyncClient() as client:
        data = {
            "code": code,
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "redirect_uri": settings.GOOGLE_REDIRECT_URI,
            "grant_type": "authorization_code",
            "code_verifier": code_verifier,
        }
        resp = await client.post(GOOGLE_TOKEN_URL, data=data)
        resp.raise_for_status()
        return resp.json()


async def refresh_access_token(refresh_token: str) -> Dict[str, Any]:
    async with httpx.AsyncClient() as client:
        data = {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        }
        resp = await client.post(GOOGLE_TOKEN_URL, data=data)
        resp.raise_for_status()
        return resp.json()


async def ensure_valid_token(session: AsyncSession, mail_account: MailAccount) -> str:
    """Refresh token if needed and return decrypted access token. Updates DB if refreshed."""
    now = datetime.now(timezone.utc)
    if mail_account.token_expires_at and mail_account.token_expires_at > now + timedelta(minutes=5):
        return decrypt_token(mail_account.encrypted_access_token)

    refresh = decrypt_token(mail_account.encrypted_refresh_token)
    if not refresh:
        raise ValueError("No refresh token available")

    tokens = await refresh_access_token(refresh)
    access = tokens["access_token"]
    expires_in = tokens.get("expires_in", 3600)
    new_expires = now + timedelta(seconds=expires_in)

    # If new refresh token provided, rotate
    if "refresh_token" in tokens:
        mail_account.encrypted_refresh_token = encrypt_token(tokens["refresh_token"])

    mail_account.encrypted_access_token = encrypt_token(access)
    mail_account.token_expires_at = new_expires
    await session.commit()
    return access
