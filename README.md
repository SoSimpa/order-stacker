# Order Stacker Backend

FastAPI backend that connects to Gmail via OAuth 2.0 + IMAP, scrapes order confirmations, parses metadata, and stacks orders into time windows.

## Setup

1. Generate secrets:

```bash
# JWT secret
python -c "import secrets; print(secrets.token_urlsafe(32))"

# Fernet encryption key
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

2. Copy `.env.example` to `.env` and fill values (including Google OAuth credentials from Google Cloud Console with Gmail IMAP scope).

3. Start services:

```bash
docker compose up --build
```

4. Run migrations (after first start):

```bash
docker compose exec api alembic upgrade head
```

5. Open API docs: http://localhost:8000/docs

6. Dagster UI: http://localhost:3000

## Key Endpoints

- `POST /auth/register` / `POST /auth/login`
- `GET /auth/google/login` → OAuth flow
- `POST /sync/trigger` — incremental IMAP sync + parse
- `GET /orders/stacked?window=daily` — stacked groups

## Tests

```bash
pytest tests/
```
