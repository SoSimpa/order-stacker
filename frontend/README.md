# Order Stacker Frontend

Next.js 14 (App Router) + TypeScript + Tailwind + shadcn/ui dashboard for the Order Stacker FastAPI backend.

## Setup

```bash
cd frontend
npm install
cp .env.example .env.local   # optional
npm run dev
```

Open http://localhost:3000

The app expects the FastAPI backend at `http://localhost:8000` (or set `NEXT_PUBLIC_API_URL`).

## Features

- `/login` and `/register` — JWT auth, token stored in localStorage
- Axios client automatically attaches `Authorization: Bearer <token>`
- Dashboard (`/`):
  - Connect Gmail button
  - Time-window selector (hourly / daily / weekly / custom hours)
  - Date range + Sync Mailbox button with toast notifications
  - KPI cards (Total Spend, Total Orders, Time Stacks)
  - Recharts bar chart of spend and order count per window
  - Accordion list of stacked windows with expandable order tables

## Environment

```
NEXT_PUBLIC_API_URL=http://localhost:8000
```
