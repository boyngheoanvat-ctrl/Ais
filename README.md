# ERI Account Manager

A small PostgreSQL-backed account-record manager with an admin dashboard.

## Features
- Store account email, manually recorded plan, status, source and notes.
- Admin API key protection for all API routes.
- Dashboard counters, search, delete and CSV export.
- PostgreSQL persistence.

## Deploy on Render
1. Create a PostgreSQL database and copy its internal connection string.
2. Create a Web Service from this repository, runtime Node.
3. Build command: `npm install`; start command: `npm start`.
4. Set `DATABASE_URL` to the PostgreSQL connection string.
5. Set `ADMIN_API_KEY` to a long random secret.
6. Deploy and open the service URL.

A persistent PostgreSQL database is required; the service filesystem is not used for account storage.

## API
All `/api/*` routes require the `x-admin-key` header.
- `GET /api/health`
- `GET /api/accounts`
- `POST /api/accounts`
- `PATCH /api/accounts/:id`
- `DELETE /api/accounts/:id`

Plan values are manual record labels (`free`, `plus`, `unknown`). They are not proof of a live ChatGPT subscription. This application does not create ChatGPT accounts, authenticate to OpenAI on behalf of account holders, or grant subscription entitlements.
