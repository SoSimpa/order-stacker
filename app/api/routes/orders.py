from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, text
from pydantic import BaseModel
from datetime import datetime, date
from typing import List, Optional
import uuid

from app.db.session import get_db
from app.db.models import User, MailAccount, ParsedOrder
from app.core.security import decode_token
from app.services.oauth_google import ensure_valid_token
from app.services.imap_client import GmailIMAPClient
from app.services.order_parser import OrderParser

router = APIRouter(tags=["orders"])


class SyncRequest(BaseModel):
    start_date: Optional[date] = None
    end_date: Optional[date] = None


@router.post("/sync/trigger")
async def trigger_sync(
    req: SyncRequest,
    db: AsyncSession = Depends(get_db),
):
    # For skeleton, pick first mail account
    result = await db.execute(select(MailAccount).limit(1))
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="No mail account")

    access_token = await ensure_valid_token(db, account)
    client = GmailIMAPClient(account.email_address, access_token)
    client.connect()

    uids = client.search_messages(
        since=req.start_date and datetime.combine(req.start_date, datetime.min.time()),
        before=req.end_date and datetime.combine(req.end_date, datetime.min.time()),
        min_uid=account.last_synced_uid,
    )

    parser = OrderParser()
    synced = 0
    for uid in uids[:50]:  # limit for demo
        header = client.fetch_header(uid)
        if not header:
            continue
        subject = GmailIMAPClient.decode_subject(header)
        if not any(k in subject.lower() for k in ["order", "confirmation", "receipt", "purchase"]):
            continue
        full = client.fetch_full(uid)
        if not full:
            continue
        parsed = parser.parse_email(full)
        if parsed:
            order = ParsedOrder(
                user_id=account.user_id,
                mail_account_id=account.id,
                message_id=str(uid),  # or Message-ID header
                merchant=parsed.get("merchant"),
                order_number=parsed.get("order_number"),
                total_amount=parsed.get("total_amount"),
                currency=parsed.get("currency"),
                items_json=parsed.get("items"),
                ordered_at=datetime.fromisoformat(parsed["ordered_at"]) if parsed.get("ordered_at") else None,
                raw_subject=parsed.get("raw_subject"),
            )
            db.add(order)
            synced += 1

    if uids:
        account.last_synced_uid = max(uids)
    await db.commit()
    client.close()
    return {"synced": synced, "uids_checked": len(uids)}


@router.get("/orders/stacked")
async def get_stacked_orders(
    window: str = "daily",
    hours: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: AsyncSession = Depends(get_db),
):
    if window not in ("hourly", "daily", "weekly") and not hours:
        raise HTTPException(status_code=400, detail="Invalid window")

    # Build DATE_TRUNC or epoch bucket
    if hours:
        trunc_expr = f"date_trunc('hour', ordered_at) + INTERVAL '1 hour' * (EXTRACT(HOUR FROM ordered_at)::int / {hours} * {hours})"
    else:
        trunc_map = {"hourly": "hour", "daily": "day", "weekly": "week"}
        trunc_expr = f"date_trunc('{trunc_map[window]}', ordered_at)"

    query = text(f"""
        SELECT
            {trunc_expr} AS window_start,
            {trunc_expr} + INTERVAL '1 {trunc_map.get(window, "hour") if not hours else "hour"}' AS window_end,
            COUNT(*) AS order_count,
            COALESCE(SUM(total_amount), 0) AS total_spend,
            json_agg(json_build_object(
                'id', id,
                'merchant', merchant,
                'order_number', order_number,
                'total_amount', total_amount,
                'ordered_at', ordered_at
            )) AS orders
        FROM parsed_orders
        WHERE ordered_at IS NOT NULL
        GROUP BY window_start
        ORDER BY window_start
    """)

    result = await db.execute(query)
    rows = result.mappings().all()
    return [dict(row) for row in rows]
