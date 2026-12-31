from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel, EmailStr
from typing import Optional, List
import uuid

from app.db.session import get_db
from app.db.models import MailAccount
from app.core.security import encrypt_token

router = APIRouter(prefix="/accounts", tags=["accounts"])


class AccountCreate(BaseModel):
    provider: str  # "icloud" | "google"
    email_address: EmailStr
    password: Optional[str] = None


class AccountOut(BaseModel):
    id: uuid.UUID
    provider: str
    email_address: str
    has_credentials: bool

    class Config:
        from_attributes = True


@router.get("", response_model=List[AccountOut])
async def list_accounts(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(MailAccount))
    accounts = result.scalars().all()
    return [
        AccountOut(
            id=a.id,
            provider=a.provider,
            email_address=a.email_address,
            has_credentials=bool(a.encrypted_access_token or a.encrypted_refresh_token),
        )
        for a in accounts
    ]


@router.post("", response_model=AccountOut)
async def create_account(data: AccountCreate, db: AsyncSession = Depends(get_db)):
    if data.provider == "icloud" and not data.password:
        raise HTTPException(status_code=400, detail="App-specific password required for iCloud")

    from app.db.models import User
    result = await db.execute(select(User).limit(1))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=400, detail="Register a user first")

    encrypted = encrypt_token(data.password) if data.password else None
    account = MailAccount(
        user_id=user.id,
        provider=data.provider,
        email_address=data.email_address,
        encrypted_access_token=encrypted,
    )
    db.add(account)
    await db.commit()
    await db.refresh(account)
    return AccountOut(
        id=account.id,
        provider=account.provider,
        email_address=account.email_address,
        has_credentials=True,
    )


@router.delete("/{account_id}")
async def delete_account(account_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(MailAccount).where(MailAccount.id == account_id))
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    await db.delete(account)
    await db.commit()
    return {"ok": True}
