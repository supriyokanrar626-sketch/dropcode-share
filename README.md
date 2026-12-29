<div align="center">

# DropCode

### Share anything with just 4 characters.

**Text, code, files and images — one short code, QR and link.**
No account. No build step. Runs free on Vercel + Supabase.

**[🚀 Live demo: dropcode-share.vercel.app](https://dropcode-share.vercel.app/)**

[![Live demo](https://img.shields.io/badge/Live-dropcode--share.vercel.app-000000?logo=vercel&logoColor=white)](https://dropcode-share.vercel.app/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-3C873A?logo=nodejs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)](https://expressjs.com)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Storage-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com)
[![Vanilla JS](https://img.shields.io/badge/Frontend-Vanilla_JS-F7DF1E?logo=javascript&logoColor=black)](#tech-stack)
[![No build step](https://img.shields.io/badge/Build_step-none-2F9E63)](#tech-stack)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<img src="docs/preview.png" alt="DropCode — Share anything with just 4 characters" width="100%" />

</div>

## Why DropCode?

DropCode is a small sharing app: paste text or code, drop a file or an image, and get a 4-character code with a QR code and a direct link. Send the code to anyone — they type it in (or open the link) and get the content instantly, then it expires and disappears.

- 🔤 **Text & code sharing** — up to 200,000 characters, indentation and line breaks kept exactly as written. Received code is syntax-highlighted with line numbers and can be copied or downloaded as `.txt`.
- 📎 **Files & images** — up to 50 MB; drag & drop, browse or paste a screenshot with `Ctrl+V`. Supported images (`PNG, JPG, GIF, WebP, BMP, AVIF`) show an inline preview when opened.
- 🏷️ **Optional name** — give each share a name (a separate name per tab). Text/code names appear in My Shares and in the received window bar on your device; file/image names rename the upload, download and `Content-Disposition` (the original extension is kept and blocked extensions are refused).
- ⏳ **Expiry** — 10 minutes, 1 hour, 1 day or 7 days.
- 👁️ **Max views** — unlimited, 1 or 5. **Burn after read** forces a single view and deletes the share once it has been read.
- 🔒 **Optional password** — unlocked inline on the Receive card, hashed with `scrypt` + a random salt and compared in constant time. A wrong password never counts as a view.
- 📱 **QR & direct link** — every share gets a QR code and a `/?code=K7QX` link that auto-fills and opens the code.
- 🧰 **Small conveniences** — Clear on both Send and Receive, one-click **Paste** from the clipboard in Receive, recent codes (last 5), and My Shares with copy, delete and clear-expired.
- 🎨 **Hand-drawn design** — paper & purple ink theme, fully responsive from 320 px phones up to wide desktops.
- 🪶 **Tiny stack** — Express on the server, plain HTML/CSS/JS on the client, Supabase for Postgres and file storage. No framework, no bundler, no build step.

## How it works

1. **Send** — pick Text / Code / File / Image, add an optional name, expiry, view limit, burn-after-read and password, then hit **Create share**.
2. **Share** — you get a 4-character code, QR code and link. Copy either and send it however you like.
3. **Receive** — type or paste the code (or open the `/?code=XXXX` link) and press **Fetch**. If the share is locked, enter the password inline. Read it, copy it or download it before it expires.

### Architecture

```text
                     ┌──────────────────────────────┐
  Browser ──────────▶│ Vercel CDN: public/          │  HTML, CSS, JS, preview
     │               └──────────────────────────────┘
     │  /api/* (JSON, downloads)
     ▼
  ┌──────────────────────────────────────────────────────────┐
  │ Vercel Function (Express, src/app.js)                    │
  │  routes → services → storage adapter (plain fetch)       │
  └───────────────┬────────────────────────────┬─────────────┘
                  │ PostgREST + RPCs           │ Storage REST
                  ▼                            ▼
       ┌─────────────────────┐      ┌────────────────────────┐
       │ Supabase Postgres   │      │ Supabase Storage       │
       │ shares, rate_limits │      │ private bucket         │
       └─────────────────────┘      └────────────────────────┘
                                              ▲
     Browser ── PUT signed upload URL ────────┘  (file up to 50 MB, direct)
```

**Why direct uploads?** Vercel Functions cap request bodies at about 4.5 MB, so files cannot pass through the function. Instead:

1. `POST /api/share/file/init` reserves a code and returns a short-lived signed Supabase upload URL.
2. The browser `PUT`s the file straight to Supabase Storage (never seeing the service key).
3. `POST /api/share/file/complete` verifies the upload and starts the expiry clock.

Downloads are proxy-streamed from Supabase Storage through Express with backpressure, so files larger than 4.5 MB still download correctly from Vercel. A maxed-out file share is deleted only after a real (non-preview) download finishes.

## Tech stack

| Layer | What it uses |
| --- | --- |
| Runtime | Node.js 18+ (tested on Node 24), Express 4 |
| Database | Supabase Postgres (PostgREST + `security definer` RPC functions) |
| File storage | Supabase Storage — private bucket `dropcode-uploads`, 50 MB limit |
| Hosting | Vercel (Hobby, free) — Express function at `src/app.js` + static `public/` on CDN + daily cron |
| Frontend | Plain HTML, CSS and JavaScript — no build step |
| CDN (optional) | highlight.js 11.9.0 (code highlighting), qrcode 1.5.1 (QR canvas) |
| Icons & fonts | Inline SVG icons, Google Fonts with system fallbacks |

If the CDNs are unreachable, the app still works: code is shown without highlighting, QR falls back to a drawn placeholder, copy/download still work through the clipboard fallback, and everything else keeps functioning.

## Getting started (local development)

**Requirements:** [Node.js](https://nodejs.org) 18 or newer and a free [Supabase](https://supabase.com) project.

### 1. Create the Supabase project

1. Create a new project at [supabase.com/dashboard](https://supabase.com/dashboard) (the Free plan is enough).
2. Open **SQL Editor → New query** and run the whole of [`supabase/schema.sql`](supabase/schema.sql). It creates the `shares` and `rate_limits` tables, the RPC functions (`open_share`, `consume_rate_limit`, `cleanup_candidates`), Row Level Security with no public policies, and service-role-only function permissions.
3. Run [`supabase/storage.sql`](supabase/storage.sql) in a second query. It creates the private `dropcode-uploads` bucket with a 50 MB file-size limit. (You can also create it manually in **Storage → New bucket** with public access off and a 50 MB limit.)
4. Go to **Project Settings → API** and copy your **Project URL** and a **server-side secret key**: the legacy `service_role` key or a new secret key (`sb_secret_...`). Never use the `anon`/`publishable` key here, and never expose this key in the browser.

### 2. Configure and run

```bash
git clone https://github.com/<your-username>/dropcode-share.git
cd dropcode-share
npm install
cp .env.example .env
# edit .env with your Supabase URL, secret key and a random CRON_SECRET
npm start
```

Open **http://localhost:3000**.  **Live Link** -> https://dropcode-share.vercel.app/

`npm start` runs `node src/app.js`, serves `public/` locally, and runs an expiry cleanup every 60 seconds. Environment variables are also read from `.env` for local development (on Vercel they come from Project Settings).

To use another port:

```bash
# macOS / Linux
PORT=4000 npm start

# Windows PowerShell
$env:PORT=4000; npm start
```

### 3. Run the tests

```bash
npm test
```

The test suite needs no credentials or network access. It runs the real SQL schema in an in-process Postgres (PGlite) and emulates Supabase's PostgREST + Storage REST APIs, covering text/file shares, passwords, view limits, burn-after-read, previews, download streaming, rate limiting, cleanup and unconfigured-app behavior.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Project URL from Supabase, e.g. `https://abcdefghijklmnop.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only secret key (`service_role` JWT or `sb_secret_...`). Never expose it to the browser or commit it. |
| `SUPABASE_BUCKET` | No | Storage bucket name. Default: `dropcode-uploads` |
| `CRON_SECRET` | Recommended | Protects `GET /api/cron/cleanup`. Vercel sends it automatically as `Authorization: Bearer <value>` for its cron job. Use a long random string, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. If unset, the cron endpoint always returns `401`. |
| `PORT` | No | Local server port (default `3000`). Vercel sets this automatically. |

`.env` and `.env.*` are git-ignored (except `.env.example`).

## Deploying to Vercel (Hobby, free)

> **Live deployment:** [dropcode-share.vercel.app](https://dropcode-share.vercel.app/) — health check at [`/api/health`](https://dropcode-share.vercel.app/api/health).

1. **Push this repository to GitHub** (make sure `.env` is not committed).
2. In the [Vercel dashboard](https://vercel.com/new), **Add New → Project** and import the repository.
   - Vercel auto-detects Express from `src/app.js` (`module.exports = app`). **Leave Build Command and Output Directory empty/default** — the frontend in `public/` is served by the CDN and the API runs as one Vercel Function.
   - If you are reusing an old project that had custom build settings (for example an Output Directory override), clear those settings or create a fresh Vercel project instead.
3. Under **Settings → Environment Variables**, add for Production (and Preview if you want):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_BUCKET` = `dropcode-uploads`
   - `CRON_SECRET` = a long random string
4. Click **Deploy**. Once it finishes, open `https://<your-app>.vercel.app/api/health` — it should return `{"ok":true}`.
5. The included [`vercel.json`](vercel.json) registers a daily cron job at `03:00 UTC` that calls `GET /api/cron/cleanup` with your `CRON_SECRET`. You can verify manual runs in **Settings → Cron Jobs** (Vercel calls this **Cron Jobs** / **Schedules** depending on dashboard version) and trigger one manually if needed.

**Optional — Vercel CLI:** `npm i -g vercel`, then `vercel` / `vercel --prod` from the project folder, and add the same environment variables with `vercel env add`.

### How cleanup works

Serverless functions cannot rely on a long-running interval, so expiry is handled in three layers:

- **Lazy cleanup** — each warm function instance sweeps a small batch (up to 20 rows) at most once per minute before handling API requests.
- **Daily cron** — `GET /api/cron/cleanup` removes up to 10 batches of 100 rows per run (Hobby allows one cron run per day).
- **Local dev** — `npm start` runs cleanup every 60 seconds.

Cleanup removes expired shares, file shares that reached their view limit (10 minutes after the last allowed open, once download tokens have expired), abandoned pending uploads older than 2 hours, orphaned storage objects for those rows, and rate-limit rows older than 1 hour.

## API reference

All API errors return JSON `{ "error": "message" }` with an appropriate HTTP status (`400`, `401`, `403`, `404`, `409`, `413`, `429`, `503`). The request body limit for JSON endpoints is 4 MB.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Returns `{ "ok": true }`. |
| `POST` | `/api/share/text` | JSON body `{ text, expiryMinutes?, maxViews?, burnAfterRead?, password? }` → `201 { code, expiresAt, creatorToken }` |
| `POST` | `/api/share/file/init` | JSON body `{ filename, size, mime, expiryMinutes?, maxViews?, burnAfterRead?, password? }` → `201 { code, expiresAt, creatorToken, uploadUrl }` |
| `PUT` | `<uploadUrl>` | Direct browser upload to Supabase Storage: `multipart/form-data` with `cacheControl` and the file under an empty field name, header `x-upsert: false`. No API key is needed; the signed URL authorizes the upload. |
| `POST` | `/api/share/file/complete` | Header `x-creator-token: <creatorToken>`, JSON body `{ code }` → `200 { code, expiresAt }`. Verifies the upload and starts the expiry clock. |
| `GET` | `/api/share/:code` | Opens a share and counts a view. Password-protected shares return `{ passwordRequired: true, type }` **without** counting a view. |
| `POST` | `/api/share/:code/unlock` | JSON body `{ password }` → same payload as opening a share. Wrong password returns `401` and never counts a view. |
| `GET` | `/api/share/:code/download?token=…` | Downloads a file. Add `&preview=1` to serve supported images inline. Requires the file's `accessToken`. |
| `DELETE` | `/api/share/:code` | Deletes a share and its stored file. Requires the `x-creator-token` header. |
| `GET` | `/api/cron/cleanup` | Runs expiry cleanup. Requires `Authorization: Bearer <CRON_SECRET>`. |

`GET /api/share/:code`, `POST /api/share/:code/unlock` are rate limited to 30 attempts per minute per IP (`429` with `Retry-After`).

### Example: create and open a text share

```bash
# 1. Create a share
curl -X POST http://localhost:3000/api/share/text \
  -H "Content-Type: application/json" \
  -d '{"text":"hello from DropCode","expiryMinutes":60,"maxViews":5}'
# → { "code": "K7QX", "expiresAt": "…", "creatorToken": "…" }

# 2. Open it like a receiver
curl http://localhost:3000/api/share/K7QX
```

```json
{
  "code": "K7QX",
  "type": "text",
  "text": "hello from DropCode",
  "file": null,
  "accessToken": null,
  "viewCount": 1,
  "maxViews": 5,
  "burnAfterRead": false,
  "expiresAt": "2026-12-29T17:00:00.000Z"
}
```

### File share flow

For file shares, `type` is `"file"`, `text` is `null`, `file` is `{ "name", "size", "mime" }`, and `accessToken` is required for `/download` (valid for 10 minutes and independent of the view limit).

```text
1. POST /api/share/file/init
   → { code, creatorToken, uploadUrl, expiresAt }   # pending row, expires in 2 hours

2. PUT <uploadUrl>  (directly to Supabase Storage, from the browser)
   FormData: cacheControl="3600", file under field name ""
   Header:   x-upsert: false

3. POST /api/share/file/complete
   Header: x-creator-token: <creatorToken>
   Body:   { "code": "<code>" }
   → { code, expiresAt }                            # real expiry starts now (requested expiryMinutes)
```

`complete` checks that the object exists in storage, re-reads its real size (rejecting anything over 50 MB) and updates the share's `created_at`/`expires_at` from completion time. Calling it again for an already-completed upload is idempotent.

### Download security

- `preview=1` only serves inline for `image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/bmp` and `image/avif`. Everything else is always sent as `attachment` with `Content-Type: application/octet-stream`, `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`.
- A preview does **not** delete a share and does not count as a view. A real download of a share that has reached its view limit deletes the share and its stored file after the full body has been written.
- If the stored file is missing, the share row is cleaned up and the API returns `404`.

## Rules & limits

| Rule | Value |
| --- | --- |
| Code format | 4 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no `I`, `L`, `O`, `0`, `1`), case-insensitive |
| Expiry options | `10`, `60`, `1440`, `10080` minutes (default `60`) |
| Max views | `0` (unlimited), `1` or `5`. `burnAfterRead: true` forces `1` |
| Text size | 200,000 characters max |
| File size | 50 MB max |
| Blocked extensions | `exe`, `bat`, `cmd`, `sh`, `msi`, `dll`, `com`, `scr` |
| Password | Optional, at least 4 characters |
| Inline image previews | `png`, `jpeg`, `gif`, `webp`, `bmp`, `avif` |
| Access tokens | Valid for 10 minutes |
| Pending file uploads | Expire 2 hours after init |
| Rate limit | 30 opens / unlocks per minute per IP |

- **Expired shares** return `404` and are removed by cleanup.
- **Text shares** are deleted atomically right after the response that reaches the view limit.
- **File shares** that reach their limit cannot be opened again, but the issued access token can still preview or download for 10 minutes. A real download then deletes the share and its file (otherwise cleanup removes it when the token expires).
- **Blocked names** — custom file/image names are checked before upload; a name ending in a blocked extension (for example `virus.exe`) is rejected with a message and nothing is uploaded.
- **Upload size** is checked at init, by the bucket's 50 MB limit, and again from Storage metadata on completion.

## Privacy & security

- **No accounts.** Anyone with the code (and password, if set) can open a share until it expires or hits its view limit.
- **Service key stays server-side.** Only the Express function talks to Postgres and the private bucket with `SUPABASE_SERVICE_ROLE_KEY`. Browsers receive a short-lived signed upload URL for one random object path and nothing else.
- **Database lockdown.** Row Level Security is enabled on both tables with no policies, and the RPC functions are revoked from `public`, `anon` and `authenticated` and granted only to `service_role`.
- **Tokens are never stored in plain text.** Creator and download tokens are random 256-bit values; only their SHA-256 hashes are stored in Postgres. The creator token is returned once at creation and kept in your browser's `localStorage` for My Shares.
- **Passwords** are hashed with `crypto.scryptSync` and a per-share random salt, and verified with `crypto.timingSafeEqual`. Verification happens in Node before the atomic `open_share` RPC, so a wrong password never consumes a view.
- **Atomic operations.** View counting, burn-after-read deletion, download-token storage and rate-limit counting happen in Postgres functions, so they stay correct with concurrent requests and across serverless instances.
- **Upload safety.** File names are reduced to a safe base name, MIME types are validated (falling back to `application/octet-stream`), and HTML/SVG/other non-preview files are always downloaded as attachments — never rendered inline.
- **Transport.** Vercel and Supabase serve everything over HTTPS. DropCode is not end-to-end encrypted: the operator of the deployment can access stored text and files. Don't use it for secrets you wouldn't trust to your own server.
- **Runtime data stays out of git.** `.env`, `.env.*`, `.vercel/`, `node_modules/`, logs and the legacy local `data.json` / `uploads/` folders are ignored.

## Supabase & Vercel free-tier notes

- **Cost:** $0 — Vercel Hobby (free) + Supabase Free.
- **Supabase Free includes:** 500 MB Postgres database, 1 GB file storage, 5 GB egress + 5 GB cached egress per month, and a 50 MB maximum file upload — which matches DropCode's 50 MB limit.
- **Project pausing:** Supabase Free projects pause after **7 days of inactivity** (no API/database traffic). There is no fixed expiry — open the Supabase dashboard and restore the project, and all shares/files come back. Activity from a live deployment keeps it awake.
- **Vercel Hobby limits used here:** Express runs as a single Node.js Function; request/response bodies over ~4.5 MB are handled by direct uploads and streamed downloads; Cron Jobs are limited to once per day, with lazy cleanup covering everything in between.
- **Database cleanup:** old rate-limit rows and expired shares are deleted automatically so the 500 MB database and 1 GB bucket do not fill up over time.

## Project structure

```text
.
├── public/                  Frontend (served locally by Express, on Vercel by the CDN)
│   ├── index.html           UI markup
│   ├── style.css            Hand-drawn paper & purple ink theme
│   └── app.js               Frontend logic (plain JS, no build step)
├── src/
│   ├── app.js               Express app factory, Vercel export, local server + timer
│   ├── config.js            Env / .env loader and validation
│   ├── constants.js         Limits, options, shared constants
│   ├── lib/
│   │   ├── codes.js         Code generation (unbiased) and normalization
│   │   ├── errors.js        HttpError + asyncHandler
│   │   ├── security.js      SHA-256, timing-safe compares, scrypt passwords, tokens
│   │   └── validation.js    Request parsing, file name / MIME checks
│   ├── middleware/
│   │   ├── rateLimit.js     Per-IP open/unlock limiter backed by Postgres
│   │   └── cleanup.js       Lazy expiry cleanup for warm serverless instances
│   ├── routes/
│   │   ├── index.js         Mounts system, download and share routers under /api
│   │   ├── system.js        /health and /cron/cleanup
│   │   ├── shares.js        Create, init/complete, open, unlock, delete
│   │   └── download.js      Streaming file downloads + post-download cleanup
│   ├── services/
│   │   └── shares.js        Business logic: shares, views, passwords, cleanup
│   └── storage/
│       └── supabase.js      PostgREST + Storage REST adapter using plain fetch
├── supabase/
│   ├── schema.sql           Tables, RLS, RPCs, permissions (run first)
│   └── storage.sql          Private bucket with 50 MB limit (run second)
├── tests/
│   ├── api.test.js          Integration tests (node:test)
│   └── helpers/
│       └── mock-supabase.js PGlite-backed PostgREST + Storage mock
├── docs/
│   └── preview.png          README preview screenshot
├── vercel.json              Daily cleanup cron
├── .env.example             Environment variable template
├── package.json
├── package-lock.json
├── .gitignore
├── LICENSE                  MIT License
└── README.md
```

Created at runtime or present locally and **git-ignored** (never commit these):

```text
.env / .env.*              Secrets (only .env.example is tracked)
.vercel/                   Vercel CLI metadata
node_modules/              Dependencies (npm install recreates it)
data.json, uploads/        Legacy local storage from v1 — no longer read or written
*.log, coverage/
```

## Upgrading from v1 (file-based server)

- `server.js` was replaced by `src/app.js` and `src/`; `multer` and the old `POST /api/share/file` endpoint were removed.
- The frontend now uses `/api/share/file/init` → direct `PUT` to Supabase Storage → `/api/share/file/complete`. All UI IDs, behaviors and user-visible features are unchanged.
- Existing `data.json` and `uploads/` folders are not migrated or deleted automatically; they are ignored by git and left untouched on disk. Shares from v1 are not imported into Supabase.

## Contributing

Ideas, bug reports and pull requests are welcome — feel free to open an issue or fork the repo.

## License

[MIT](LICENSE) © 2026 Supriyo

---

<div align="center">

**DropCode** — share anything with just 4 characters. ✨

</div>
