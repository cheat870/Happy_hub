# VideoHub

A production-style video sharing platform (TikTok/YouTube-like) with real authentication, direct-to-cloud video uploads, and a full social layer: likes, comments with replies, follows, notifications, search, and admin moderation.

## Tech Stack

| Layer    | Technology |
| -------- | ---------- |
| Frontend | React 19, Vite 6, TypeScript, Tailwind CSS v4, React Router 7, Axios |
| Backend  | Node.js, Express 4, TypeScript, JWT (httpOnly cookie), Google OAuth 2.0 |
| Database | PostgreSQL + Prisma ORM |
| Storage  | Cloudflare R2 via AWS SDK v3 presigned URLs (direct browser → R2 uploads) |

## Features

- **Auth** — email register/login with bcrypt hashing, Google OAuth "Continue with Google", logout, forgot/reset password (email or dev-console link)
- **Upload** — drag & drop MP4/WebM/MOV, progress bar, thumbnails, tags; files go straight from the browser to Cloudflare R2 through presigned URLs (the Express server never proxies large files)
- **Watch** — video player, like/unlike, share, follow creator, report, tags, expandable description, view counting with duplicate protection
- **Comments** — top-level comments, replies, comment likes; authors/admins can delete
- **Feeds** — home feed (latest + following), explore categories (trending, most viewed, most liked, newest, and tag categories), infinite scroll
- **Search** — videos, users, and tags at `/search?q=`
- **Profiles** — avatar, banner, bio, follower counts, follow/unfollow
- **Dashboard** — creator stats (views, likes, followers), video management with inline visibility (public/unlisted/private), edit, delete
- **Notifications** — follows, likes, comments, replies with unread badges
- **Admin** — platform stats, user ban/delete, video/comment moderation, report queue, tag overview
- **Security** — httpOnly SameSite cookies + CSRF custom-header check, rate limiting, helmet, zod validation, strict ownership authorization, secrets only server-side

## Project Structure

```
video-sharing-platform/
├── backend/
│   ├── prisma/schema.prisma   # full data model
│   └── src/
│       ├── config/            # env validation, prisma client, R2 client
│       ├── controllers/       # route handlers
│       ├── middleware/        # auth, CSRF, rate limits, errors, validation
│       ├── routes/            # REST route mounting
│       ├── services/          # google oauth, notifications, email
│       ├── utils/
│       ├── app.ts
│       └── server.ts
├── frontend/
│   └── src/
│       ├── components/        # UI building blocks
│       ├── context/           # auth, theme, toasts
│       ├── hooks/             # infinite-scroll list
│       ├── pages/             # one file per route
│       ├── services/api.ts    # axios instance
│       └── types/
├── docs/
│   ├── SETUP.md               # local dev + Google OAuth + R2 + deployment
│   └── API.md                 # REST API reference
├── docker-compose.yml         # local PostgreSQL
└── README.md
```

## Quick Start (Local)

Prerequisites: Node.js 20+, npm, Docker Desktop (or any PostgreSQL 14+).

```bash
# 1. Database
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env          # then edit: JWT_SECRET is required (min 32 chars)
npm install
npx prisma migrate dev --name init
npm run dev                   # http://localhost:4000

# 3. Frontend (new terminal)
cd frontend
cp .env.example .env          # VITE_API_URL=/api is fine for local dev
npm install
npm run dev                   # http://localhost:5173
```

Open http://localhost:5173, register an account, and upload a video.

> **Note:** Video/image uploads need Cloudflare R2 credentials in `backend/.env`
> (`CLOUDFLARE_*`). Without them the rest of the app works, but uploading returns
> a clear "storage not configured" error. See [docs/SETUP.md](docs/SETUP.md) for the
> R2 and Google OAuth walkthroughs. Password reset emails print to the backend
> console unless `SMTP_*` is configured.

## Scripts

**Backend** (`cd backend`)

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Start dev server with auto-reload (tsx) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server |
| `npm run prisma:migrate` | Create/apply a dev migration |
| `npm run prisma:studio` | Open Prisma Studio |

**Frontend** (`cd frontend`)

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Vite dev server with `/api` proxy to :4000 |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Preview the production build |

## Documentation

- [docs/SETUP.md](docs/SETUP.md) — environment variables, Google OAuth setup, Cloudflare R2 setup, local development, production deployment
- [docs/API.md](docs/API.md) — full REST API reference
- [backend/prisma/schema.prisma](backend/prisma/schema.prisma) — database schema

## Security Notes

- Passwords are bcrypt-hashed (12 rounds); plain-text passwords are never stored.
- JWTs live in an httpOnly, SameSite=Lax cookie; non-GET API calls must send the
  `X-Requested-With: XMLHttpRequest` header (the frontend axios instance does this
  automatically) to mitigate CSRF.
- Cloudflare credentials exist only in backend environment variables; the browser
  receives short-lived presigned URLs instead.
- All SQL goes through Prisma (parameterized); all input is validated with zod.
- Rate limits: 500 requests/15 min per IP overall, 30/15 min on auth endpoints,
  40/15 min on upload endpoints.
