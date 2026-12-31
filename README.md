# Order Stacker

FastAPI + React frontend that connects to Gmail via OAuth 2.0 + IMAP, scrapes order confirmations, parses metadata, and stacks orders into time windows.

## Quick Start (with UI)

1. Generate secrets and create `.env`:

```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"          # JWT_SECRET_KEY
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"  # ENCRYPTION_KEY
cp .env.example .env
# Fill JWT_SECRET_KEY, ENCRYPTION_KEY, and Google OAuth credentials
```

2. Start everything (Postgres + API + Frontend + Dagster):

```bash
docker compose up --build
```

3. Run migrations (once Postgres is healthy):

```bash
docker compose exec api alembic upgrade head
```

4. Open the app:

- **UI**: http://localhost:5173
- **API docs**: http://localhost:8000/docs
- **Dagster**: http://localhost:3000

## Using the UI

1. Register or sign in at http://localhost:5173
2. (Optional) Click "Continue with Google" to connect a Gmail account via OAuth
3. On the dashboard, pick a date range and click **Sync now** to pull order confirmations
4. Switch between hourly / daily / weekly / custom hour windows to see stacked groups

## Testing without real Gmail

You can insert sample orders directly into Postgres and refresh the UI:

```bash
docker compose exec postgres psql -U orderstacker -d orderstacker
```

## Google OAuth Setup (for real IMAP)

1. Google Cloud Console → APIs & Services → Credentials
2. Create OAuth 2.0 Client ID (Web application)
3. Authorized redirect URI: `http://localhost:8000/auth/google/callback`
4. Enable Gmail API
5. Put Client ID + Secret in `.env`

## Tests

```bash
docker compose exec api pytest tests/ -v
```
