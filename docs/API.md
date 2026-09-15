# REST API Reference

Base URL: `/api` (proxied to the backend in dev; in production the full origin).

## Conventions

### Authentication

- The login/register/Google-callback endpoints set an **httpOnly, SameSite=Lax** cookie named `vh_token` containing a JWT.
- Authenticated requests work automatically with `credentials: 'include'` (axios: `withCredentials: true`).
- Alternatively, send `Authorization: Bearer <jwt>` — useful for scripts.
- Banned users are treated as unauthenticated on every request.

### CSRF

All non-GET requests **without** an `Authorization` header must send:

```
X-Requested-With: XMLHttpRequest
```

Requests missing it get `403 { "error": "Missing CSRF header" }`.

### Errors

Errors use the shape `{ "error": "human readable message" }` with an appropriate status code. Internal details and stack traces are never exposed. Common codes: `400` validation, `401` unauthenticated, `403` forbidden/CSRF, `404` not found, `409` conflict (duplicate), `429` rate limited, `500` unexpected.

### Pagination

List endpoints accept `?page=1&limit=12` (`limit` max 48) and respond with:

```json
{
  "items": [ ... ],
  "pagination": { "page": 1, "limit": 12, "total": 57, "hasMore": true }
}
```

### Rate limits

Per IP: **500 req / 15 min** overall, **30 / 15 min** on auth endpoints, **40 / 15 min** on upload endpoints. Exceeded → `429 { "error": "Too many requests, please try again later." }`.

---

## Auth

### `POST /auth/register`

Create an account and log in (sets cookie).

```json
{ "name": "Ada", "username": "ada", "email": "ada@example.com", "password": "secret123" }
```

- `username`: 3–20 chars, letters/numbers/underscores; auto-lowercased.
- `password`: 8–72 chars.
- `username` is optional — one is generated from the email if omitted.

`201` → `{ "user": SafeUser }` (includes `email`).

Errors: `409` email/username taken, `400` invalid fields, `429` too many attempts.

### `POST /auth/login`

```json
{ "email": "ada@example.com", "password": "secret123" }
```

`200` → `{ "user": SafeUser }`. Always runs a bcrypt comparison (timing-safe), so unknown emails and wrong passwords are indistinguishable: both return `401 { "error": "Invalid email or password" }`.

### `POST /auth/logout`

Clears the cookie. `200` → `{ "ok": true }`.

### `GET /auth/me`

`200` → `{ "user": SafeUser }` (includes `email`) when logged in, `401` otherwise.

### `GET /auth/google`

Redirects to Google's consent screen. (Browser navigation, not XHR.)

### `GET /auth/google/callback?code=...&state=...`

Exchanges the code, finds or creates the user (links by `googleId`, or by email if the email matches an existing account), sets the cookie, and redirects to `FRONTEND_URL/?signedIn=1`. Banned accounts get an error page. (Browser navigation, not XHR.)

### `POST /auth/forgot-password`

```json
{ "email": "ada@example.com" }
```

Always returns `200 { "message": "If an account exists for this email, a reset link has been sent." }` — the response never reveals whether the email exists. Creates a single-use token valid for 1 hour and emails it (or logs it to the server console in dev).

### `POST /auth/reset-password`

```json
{ "token": "...", "password": "newsecret123" }
```

`200` → `{ "ok": true }`. Errors: `400` invalid/expired/used token.

---

## Users

### `GET /users/:username`

Public profile.

`200` →

```json
{
  "user": { "id", "username", "name", "avatarUrl", "bio", "role", "createdAt",
            "followersCount", "followingCount", "videoCount", "isFollowing", "isOwner" },
  "items": [ Video ],
  "pagination": { ... }
}
```

Owners see all their videos (any visibility/status); everyone else sees only `PUBLIC` + `READY`. Supports `page`/`limit`.

### `PUT /users/profile` — auth

```json
{ "name": "Ada Lovelace", "username": "ada_l", "bio": "...", "avatarUrl": "https://.../avatars/<uid>/..." }
```

- `username` must be unique (case-insensitive).
- `avatarUrl` must be a URL inside this app's bucket under `avatars/<yourUserId>/` — i.e. obtained from `POST /upload/presigned-url` with `kind: "avatar"`.

`200` → `{ "user": SafeUser }` (includes `email`).

### `POST /users/:id/follow` — auth

Follow a user. Self-follow → `400`; unknown id → `404`. Idempotent (re-follow is a no-op). Notifies the target.

`200` → `{ "following": true, "followersCount": 12 }`

### `DELETE /users/:id/follow` — auth

Unfollow. Idempotent.

`200` → `{ "following": false, "followersCount": 11 }`

---

## Videos

### `GET /videos`

Feed/list endpoint. Query params:

| Param | Values | Effect |
| ----- | ------ | ------ |
| `feed` | `latest` (default), `trending`, `most-viewed`, `liked`, `oldest`, `following` | Ordering. `following` requires auth and shows uploads from followed creators. |
| `userId` | uuid | Filter by uploader. |
| `exclude` | uuid | Exclude one video (used for "Up next"). |
| `tag` | string | Videos having this tag. |
| `page`, `limit` | numbers | Pagination. |

`200` → `{ "items": [ Video ], "pagination": { ... } }`. `Video` includes the uploader (`user: { id, username, name, avatarUrl }`) and `likedByMe` when logged in. Only `PUBLIC` + `READY` videos are listed.

### `GET /videos/:id`

`200` → `Video` (adds `user.bio`, `user.followersCount`, `user.isFollowing`; `likedByMe` when logged in).

Visibility rules: `PUBLIC` → anyone; `PRIVATE`/`UNLISTED` → owner or admin only; otherwise `404`. Also increments nothing — views are recorded via the view endpoint.

### `POST /videos` — auth

Alias of `POST /upload/complete` (kept for spec parity).

### `PUT /videos/:id` — auth (owner or admin)

```json
{ "title": "...", "description": "...", "tags": ["tech"], "visibility": "PUBLIC", "thumbnailUrl": "https://..." }
```

All fields optional. `tags` are lowercased and `#` stripped. `thumbnailUrl` must resolve to a key under `thumbnails/<ownerId>/` in our bucket (or `null` to remove).

### `DELETE /videos/:id` — auth (owner or admin)

Deletes the database row and best-effort deletes the files in R2. `200` → `{ "ok": true }`.

### `POST /videos/:id/view`

Records a view (deduplicated per user, or per IP hash for anonymous viewers).

`200` → `{ "views": 128 }`

### `POST /videos/:id/like` / `DELETE /videos/:id/like` — auth

Idempotent (unique `userId + videoId`).

`200` → `{ "liked": true, "likesCount": 42 }`

### `GET /videos/:id/comments`

Top-level comments (descending, paginated) each with up to 200 replies (ascending).

`200` → `{ "items": [ Comment ], "pagination": { ... } }` where `Comment = { id, content, createdAt, likesCount, likedByMe, user, replies: [...] }`.

### `POST /videos/:id/comments` — auth

```json
{ "content": "Great video!", "parentId": "optional-reply-target" }
```

`parentId` must belong to a top-level comment on the same video. Notifies the video owner (or the parent comment's author for replies).

`201` → `{ "comment": Comment }`

### `POST /videos/:id/report` — auth

```json
{ "reason": "SPAM", "details": "optional context" }
```

Reasons: `SPAM`, `HARASSMENT`, `HATE_SPEECH`, `VIOLENCE`, `SEXUAL_CONTENT`, `COPYRIGHT`, `OTHER`. Creates a report for the admin queue.

---

## Upload (presigned, direct-to-R2)

The browser uploads files **directly to Cloudflare R2**; the API only signs URLs and records metadata.

### `POST /upload/presigned-url` — auth

```json
{ "kind": "video" | "thumbnail" | "avatar", "fileName": "clip.mp4", "fileType": "video/mp4", "fileSize": 12345678 }
```

Validation: videos must be `video/mp4`, `video/webm`, or `video/quicktime` and ≤ `MAX_VIDEO_MB`; images JPEG/PNG/WebP and ≤ `MAX_IMAGE_MB`.

`200` →

```json
{ "uploadUrl": "https://<account>.r2.cloudflarestorages.com/<bucket>/videos/<uid>/....?signature=...",
  "storageKey": "videos/<uid>/<uuid>-clip.mp4",
  "publicUrl": "https://pub-xxxx.r2.dev/videos/<uid>/<uuid>-clip.mp4" }
```

`uploadUrl` is valid for 10 minutes. Upload with `PUT` and header `Content-Type: <fileType>`.

Errors: `503` when R2 is not configured, `400` for disallowed type/size, `429` upload rate limit.

### `POST /upload/complete` — auth

Call after the `PUT` succeeds.

```json
{ "storageKey": "videos/<uid>/<uuid>-clip.mp4", "title": "My First Video",
  "description": "...", "tags": ["technology", "coding"],
  "thumbnailUrl": "https://.../thumbnails/<uid>/...", "duration": 62, "fileSize": 12345678 }
```

- `title` required (1–100 chars); the rest optional (`description` ≤ 2000, ≤ 10 tags ≤ 30 chars).
- `thumbnailUrl` must point into our bucket under `thumbnails/<uid>/`.
- The server verifies the object actually exists in R2 before creating the row.

`201` → `{ "video": Video }` with `status: "READY"`.

---

## Comments

### `DELETE /comments/:id` — auth (author or admin)

Deletes the comment and all its replies; decrements the video's counter accordingly.

`200` → `{ "ok": true }`

### `POST /comments/:id/like` / `DELETE /comments/:id/like` — auth

Idempotent.

`200` → `{ "liked": true, "likesCount": 7 }`

---

## Search

### `GET /search?q=python`

`q` required, ≤ 100 chars, split into tokens. Matches videos by title/description (case-insensitive) or tag, and users by username/name.

`200` →

```json
{
  "videos": [ Video ],
  "users": [ { "id", "username", "name", "avatarUrl", "bio", "followersCount", "videoCount" } ]
}
```

---

## Notifications — auth

### `GET /notifications`

Query: `unread=1` to filter, plus `page`/`limit`.

`200` → `{ "items": [ Notification ], "unreadCount": 3, "pagination": { ... } }`

`Notification = { id, type: "FOLLOW" | "VIDEO_LIKE" | "COMMENT" | "COMMENT_REPLY", read, createdAt, actor: SafeUser, video: { id, title, thumbnailUrl } | null, commentId }`

### `POST /notifications/read`

```json
{ "id": "..." }
```

Marks one (own) notification read. `200` → `{ "ok": true }`

### `POST /notifications/read-all`

Marks all of the caller's notifications read. `200` → `{ "ok": true }`

---

## Dashboard — auth

### `GET /dashboard/videos`

The caller's own videos — **all** visibilities and statuses, newest first. Supports `page`/`limit`.

`200` → `{ "items": [ Video ], "pagination": { ... } }`

### `GET /dashboard/stats`

`200` → `{ "totalVideos": 4, "totalViews": 1200, "totalLikes": 88, "followers": 23 }`

---

## Admin — auth + role `ADMIN`

Everything here returns `403` for non-admins.

### `GET /admin/stats`

`200` → `{ "totalUsers", "bannedUsers", "totalVideos", "totalComments", "totalViews", "storageBytes" }`

### `GET /admin/users`

Query: `q` (matches username/email/name), `page`, `limit`.

`200` → `{ "items": [ AdminUser ], "pagination": { ... } }`
`AdminUser = SafeUser + { banned, videoCount, followersCount }` (includes `email`).

### `POST /admin/users/:id/ban`

```json
{ "banned": true }
```

Self-ban → `400`. Banned users immediately lose access.

### `DELETE /admin/users/:id`

Deletes the user (cascades videos/comments/etc.) and best-effort deletes all their uploaded files under `videos/<userId>/`. Self-delete → `400`.

### `GET /admin/videos`

Query: `q` (title), `page`, `limit`. `200` → `{ "items": [ Video ], "pagination": { ... } }`

### `DELETE /admin/videos/:id`

Deletes the video and its stored files. `200` → `{ "ok": true }`

### `GET /admin/comments`

`200` → `{ "items": [ Comment & { video: { id, title } } ], "pagination": { ... } }` (newest first).

### `DELETE /admin/comments/:id`

`200` → `{ "ok": true }`

### `GET /admin/reports?status=OPEN`

Status: `OPEN` (default) | `RESOLVED` | `DISMISSED`. `200` → `{ "items": [ Report ] }` (max 100).

`Report = { id, reason, details, status, createdAt, reporter: SafeUser, video: { id, title, thumbnailUrl, user: SafeUser } }`

### `POST /admin/reports/:id/resolve`

```json
{ "action": "RESOLVED" | "DISMISSED" }
```

`200` → `{ "report": Report }`

### `GET /admin/tags`

All tags with usage counts. `200` → `{ "items": [ { "tag": "tech", "count": 42 } ] }`

---

## Health

### `GET /health`

`200` → `{ "ok": true }` (no rate limit, no CSRF check).

---

## Object shapes

```ts
SafeUser = { id, username, name, avatarUrl: string | null, bio, role: "USER" | "ADMIN",
             createdAt, email? }

Video = { id, userId, title, description, videoUrl, thumbnailUrl: string | null, storageKey,
          duration: number | null, fileSize: number | null,   // BigInt serialized as number
          views, likesCount, commentsCount, tags: string[],
          visibility: "PUBLIC" | "PRIVATE" | "UNLISTED",
          status: "PROCESSING" | "READY" | "FAILED",
          createdAt, updatedAt,
          user?: { id, username, name, avatarUrl, bio?, followersCount?, isFollowing? },
          likedByMe?: boolean }
```
