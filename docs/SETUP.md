# Setup Guide

- [1. Environment variables](#1-environment-variables)
- [2. Local development](#2-local-development)
- [3. Database migrations](#3-database-migrations)
- [4. Google OAuth setup](#4-google-oauth-setup)
- [5. Cloudflare R2 setup](#5-cloudflare-r2-setup)
- [6. Email (password reset)](#6-email-password-reset)
- [7. Making yourself an admin](#7-making-yourself-an-admin)
- [8. Production deployment](#8-production-deployment)
- [9. Troubleshooting](#9-troubleshooting)

---

## 1. Environment variables

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and fill in:

| Variable | Required | Notes |
| -------- | :------: | ----- |
| `NODE_ENV` | yes | `development` locally, `production` in prod |
| `PORT` | yes | API port, default `4000` |
| `BACKEND_URL` | yes | e.g. `http://localhost:4000` |
| `FRONTEND_URL` | yes | e.g. `http://localhost:5173` (dev) — used for CORS and OAuth redirects |
| `DATABASE_URL` | yes | `postgresql://videohub:videohub@localhost:5433/videohub?schema=public` with the Docker compose DB (compose maps host 5433 → container 5432) |
| `JWT_SECRET` | yes | Random string, **minimum 32 characters**. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | no | Default `7d` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` | for Google login | See [section 4](#4-google-oauth-setup) |
| `CLOUDFLARE_ACCOUNT_ID` | for uploads | See [section 5](#5-cloudflare-r2-setup) |
| `CLOUDFLARE_R2_ACCESS_KEY_ID` / `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | for uploads | API token credentials (section 5) |
| `CLOUDFLARE_R2_BUCKET_NAME` | for uploads | e.g. `videohub` |
| `CLOUDFLARE_R2_PUBLIC_URL` | for uploads | Public bucket URL, e.g. `https://pub-xxxx.r2.dev` or your custom domain |
| `MAX_VIDEO_MB` | no | Per-video upload cap, default `512` |
| `MAX_IMAGE_MB` | no | Thumbnail/avatar cap, default `5` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | no | If unset, password-reset links are printed to the backend console |

The backend validates all of this at boot with zod and refuses to start if something required is missing or invalid — read the error, fix the value, restart.

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env`:

| Variable | Notes |
| -------- | ----- |
| `VITE_API_URL` | `/api` for local dev (Vite proxies `/api` → `http://localhost:4000`). In production set the full origin, e.g. `https://api.example.com/api` — or leave `/api` if the API is served from the same domain. |

Never put server secrets (Cloudflare keys, Google secret, JWT secret, database URL) in any `VITE_*` variable — Vite inlines them into the public JavaScript bundle.

## 2. Local development

Prerequisites: **Node.js 20+**, **npm**, and **Docker Desktop** (or your own PostgreSQL 14+).

```bash
# From the project root (video-sharing-platform/)

# 1. Start PostgreSQL
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env
#   → edit .env (at minimum JWT_SECRET)
npm install
npx prisma migrate dev --name init
npm run dev

# 3. Frontend (second terminal)
cd frontend
cp .env.example .env
npm install
npm run dev
```

- API: http://localhost:4000 (`/health` returns `{ "ok": true }`)
- App: http://localhost:5173

Stop the database with `docker compose down` (add `-v` to also delete the data volume).

## 3. Database migrations

The schema lives in `backend/prisma/schema.prisma`.

```bash
cd backend

# Create/apply a migration during development (also regenerates the client)
npx prisma migrate dev --name <describe_the_change>

# Apply existing migrations in production/staging (no prompts)
npm run prisma:deploy

# Regenerate the Prisma client only
npm run prisma:generate

# Browse/edit data
npm run prisma:studio
```

## 4. Google OAuth setup

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a project (e.g. `videohub`), then open **APIs & Services → OAuth consent screen**.
   - Choose **External**, fill in the app name and your email, and add your email as a **Test user** while the app is in "Testing" mode.
3. Open **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - **Authorized JavaScript origins:** `http://localhost:5173` and `http://localhost:4000`
   - **Authorized redirect URIs:** `http://localhost:4000/api/auth/google/callback`
     (in production add `https://api.yourdomain.com/api/auth/google/callback`)
4. Copy the **Client ID** and **Client Secret** into `backend/.env`:

   ```
   GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxxx
   GOOGLE_CALLBACK_URL=http://localhost:4000/api/auth/google/callback
   ```

5. Restart the backend. The log line `Google OAuth: configured` confirms it.
6. The login/register pages automatically show **Continue with Google** when configured.

How the flow works: the frontend links to `GET /api/auth/google` → Google →
`GET /api/auth/google/callback?code=...` → the backend exchanges the code for the
user's profile, finds or creates the account (matching by `googleId` or `email`),
sets the same httpOnly JWT cookie as email login, and redirects to `FRONTEND_URL/?signedIn=1`.

## 5. Cloudflare R2 setup

Video and image files are uploaded **directly from the browser to R2** using presigned URLs — the Express server only signs URLs and records metadata, so it never handles large payloads.

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), open **R2 → Create bucket**. Name it e.g. `videohub`. Bucket names are global — pick something unique.
2. Objects are stored under prefixes `videos/<userId>/`, `thumbnails/<userId>/`, and `avatars/<userId>/` — R2 has no real folders, so just use these key prefixes; nothing else to create.
3. Enable public access so uploaded files can be streamed:
   - **Settings → Public access**, either attach a custom domain (recommended for production) or use the managed `https://pub-xxxx.r2.dev` dev URL. This value is `CLOUDFLARE_R2_PUBLIC_URL`.
4. Create API credentials the backend can use to sign URLs:
   - **R2 → Manage R2 API Tokens → Create API token**.
   - Permissions: **Object Read & Write**, scope: your bucket.
   - Copy the **Access Key ID** and **Secret Access Key** (shown once).
5. Find your **Account ID** on the R2 overview page (right sidebar).
6. Fill in `backend/.env`:

   ```
   CLOUDFLARE_ACCOUNT_ID=xxxxxxxx
   CLOUDFLARE_R2_ACCESS_KEY_ID=xxxxxxxx
   CLOUDFLARE_R2_SECRET_ACCESS_KEY=xxxxxxxx
   CLOUDFLARE_R2_BUCKET_NAME=videohub
   CLOUDFLARE_R2_PUBLIC_URL=https://pub-xxxx.r2.dev
   ```

7. Restart the backend — the log line `Cloudflare R2: configured` confirms it.

Upload flow: `POST /api/upload/presigned-url` → browser `PUT`s the file to the returned URL → `POST /api/upload/complete` creates the database record. File type (MP4/WebM/MOV, JPEG/PNG/WebP) and size are validated both when signing and when completing.

## 6. Email (password reset)

When a user requests a password reset, the backend needs to send them a link.

- **Without SMTP** (local dev): leave `SMTP_*` blank. The reset link is printed to the
  backend console as `[email:dev] Password reset link for <email>: <url>` — copy the URL into the browser.
- **With SMTP**: set `SMTP_HOST`, `SMTP_PORT` (e.g. 465), `SMTP_USER`, `SMTP_PASS`, and
  `SMTP_FROM` (e.g. `VideoHub <no-reply@yourdomain.com>`). Works with any SMTP provider
  (Gmail app passwords, Mailgun, Resend SMTP, etc.).

Reset tokens are single-use, expire after 1 hour, and are stored only as SHA-256 hashes.

## 7. Making yourself an admin

There is no public "make me admin" endpoint (that would be a privilege-escalation hole). Promote a user directly in the database:

```bash
docker compose exec postgres psql -U videohub -d videohub \
  -c "UPDATE \"User\" SET role = 'ADMIN' WHERE username = 'yourusername';"
```

The role is read on every authenticated request, so no restart is needed. `/admin` is then visible in your user menu.

## 8. Production deployment

### Backend (Render / Railway / Fly.io / VPS)

1. Provision **PostgreSQL 14+** (managed or self-hosted) and note the connection string.
2. Deploy the `backend/` directory:
   - Build command: `npm install && npx prisma generate && npm run build && npx prisma migrate deploy`
   - Start command: `npm start`
3. Set all env vars from section 1 with production values:
   - `NODE_ENV=production`, `BACKEND_URL=https://api.yourdomain.com`, `FRONTEND_URL=https://yourdomain.com`
   - Strong `JWT_SECRET` (64+ random chars)
   - `GOOGLE_CALLBACK_URL=https://api.yourdomain.com/api/auth/google/callback` and add that URI in the Google console
   - All `CLOUDFLARE_R2_*` values; for `CLOUDFLARE_R2_PUBLIC_URL` prefer a custom domain on the bucket
   - `SMTP_*` for real password-reset email
4. Terminate HTTPS at the platform/load balancer; the app sets `trust proxy` and marks cookies `Secure` automatically in production.

### Frontend (Cloudflare Pages / Netlify / Vercel / static host)

1. Build command: `cd frontend && npm install && npm run build`
2. Publish directory: `frontend/dist`
3. Env var: `VITE_API_URL=https://api.yourdomain.com/api`
4. Add the SPA fallback: all routes rewrite to `/index.html` (most static hosts have a setting for this — e.g. Pages: `_redirects` with `/* /index.html 200`).

### CORS

The backend only accepts credentialed requests from `FRONTEND_URL`, so set it exactly to the origin where the frontend is served (no trailing slash).

## 9. Troubleshooting

| Symptom | Fix |
| ------- | --- |
| Backend exits at boot with a zod error | A required env var is missing/invalid — read the message; common misses are `JWT_SECRET` (< 32 chars) and `DATABASE_URL` |
| `P1001: Can't reach database` | `docker compose up -d` isn't running, or `DATABASE_URL` points at the wrong host/port |
| Prisma migration fails after a schema change | Never edit applied migrations by hand; create a new one with `npx prisma migrate dev --name fix` |
| "Storage is not configured" on upload | Missing/invalid `CLOUDFLARE_*` vars — check the boot log for `Cloudflare R2: not configured` |
| Google button missing or OAuth fails | `GOOGLE_*` vars unset, or the redirect URI isn't registered **exactly** (scheme, host, path, no trailing slash) in Google Cloud |
| `403 Missing CSRF header` | Non-GET requests must send `X-Requested-With: XMLHttpRequest`; the bundled axios instance does this automatically — don't remove it |
| Logged in but `/api/auth/me` returns 401 | Cookie blocked (third-party context, or frontend/backend on different sites without CORS credentials); check that you access the app via `FRONTEND_URL` |
| Video plays in dev but not prod | `CLOUDFLARE_R2_PUBLIC_URL` must be publicly reachable and allow hotlinking; if you changed it, old rows still point at the old URL |
