# ERI Account Manager

PostgreSQL-backed account-record manager with an admin dashboard.

## Features
- Persistent account records in PostgreSQL.
- Admin API key protection for management routes.
- Dashboard search, status tracking, deletion and CSV export.
- Authenticated JSON backup download and additive restore (duplicate emails are skipped).
- Public database health endpoint at `/api/health`.
- Official ChatGPT signup and Plus checkout handoff; the account holder completes signup, verification and payment directly with OpenAI.
- Virtual-card UI remains disabled until an approved issuer program and a verified issuer adapter/secure card-data flow are available.

## Deploy on Render
1. Create a PostgreSQL database and set `DATABASE_URL`.
2. Create a Node web service from this repository.
3. Build command: `npm install`; start command: `npm start`.
4. Set `ADMIN_API_KEY` to a long random secret.
5. Deploy the `deploy-free` branch.

The web service filesystem is not used for account storage. PostgreSQL is the source of truth. Download JSON backups regularly from the dashboard and store them outside Render.

## API
All management routes require `x-admin-key`. The health endpoint is public.
- `GET /api/health`
- `GET /api/accounts`
- `POST /api/accounts`
- `PATCH /api/accounts/:id`
- `DELETE /api/accounts/:id`
- `GET /api/backup`
- `POST /api/backup/restore`

Backup restore is additive: existing records with the same email are left unchanged.

## Important integration limits
- ERI tracks records; it does not create ChatGPT accounts, collect OpenAI passwords/OTPs, or grant Plus entitlements. Account creation and subscription purchase must be completed in the official ChatGPT flow.
- A `plus_active` label is an admin-recorded status, not an API-verified OpenAI entitlement.
- Nium issuance requires an approved card program, production credentials, a program-specific card product and a validated secure card-details flow. The current card endpoint deliberately does not issue cards.
- Render's current free PostgreSQL instance has an expiry date. Upgrade or migrate it before expiry to avoid service interruption; retain external backups.

