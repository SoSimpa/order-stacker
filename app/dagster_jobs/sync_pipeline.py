from dagster import asset, schedule, Definitions, RunRequest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.session import AsyncSessionLocal
from app.db.models import MailAccount
from app.services.oauth_google import ensure_valid_token
from app.services.imap_client import GmailIMAPClient
from app.services.order_parser import OrderParser
from datetime import datetime


@asset
async def sync_all_mailboxes():
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(MailAccount))
        accounts = result.scalars().all()
        parser = OrderParser()
        total_synced = 0

        for account in accounts:
            try:
                access = await ensure_valid_token(session, account)
                client = GmailIMAPClient(account.email_address, access)
                client.connect()
                uids = client.search_messages(min_uid=account.last_synced_uid)
                for uid in uids[:20]:
                    full = client.fetch_full(uid)
                    if full:
                        parsed = parser.parse_email(full)
                        if parsed:
                            # insert logic omitted for brevity in asset
                            total_synced += 1
                if uids:
                    account.last_synced_uid = max(uids)
                client.close()
            except Exception as e:
                print(f"Sync failed for {account.email_address}: {e}")

        await session.commit()
    return {"synced": total_synced}


@schedule(cron_schedule="0 */6 * * *", job=None)  # every 6 hours; attach to job in real setup
def periodic_sync_schedule(context):
    return RunRequest()


defs = Definitions(assets=[sync_all_mailboxes], schedules=[periodic_sync_schedule])
