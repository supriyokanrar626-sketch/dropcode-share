<div align="center">

# DropCode

### Share anything with just 4 characters.

**Text, code, files and images — one short code, QR and link.**
No account. No database.

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-3C873A?logo=nodejs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)](https://expressjs.com)
[![Vanilla JS](https://img.shields.io/badge/Frontend-Vanilla_JS-F7DF1E?logo=javascript&logoColor=black)](#tech-stack)
[![No database](https://img.shields.io/badge/Database-none-6B4DF0)](#project-structure)

https://github.com/user-attachments/assets/fbb0fafe-fc35-4659-bb4c-75746598eeb3


</div>

## Why DropCode?

DropCode is a small self-hosted sharing app: paste text or code, drop a file or an image, and get a 4-character code with a QR code and a direct link. Send the code to anyone — they type it in (or open the link) and get the content instantly, then it expires and disappears.

- 🔤 **Text & code sharing** — up to 200,000 characters, indentation and line breaks kept exactly as written. Received code is syntax-highlighted with line numbers and can be copied or downloaded as `.txt`.
- 📎 **Files & images** — up to 50 MB; drag & drop, browse or paste a screenshot with `Ctrl+V`. Supported images (`PNG, JPG, GIF, WebP, BMP, AVIF`) show an inline preview when opened.
- 🏷️ **Optional name** — give each share a name (a separate name per tab). Text/code names appear in My Shares and in the received window bar on your device; file/image names rename the upload, download and `Content-Disposition` (the original extension is kept and blocked extensions are refused).
- ⏳ **Expiry** — 10 minutes, 1 hour, 1 day or 7 days.
- 👁️ **Max views** — unlimited, 1 or 5. **Burn after read** forces a single view and deletes the share once it has been read.
- 🔒 **Optional password** — unlocked inline on the Receive card, hashed with `scrypt` + a random salt and compared in constant time. A wrong password never counts as a view.
- 📱 **QR & direct link** — every share gets a QR code and a `/?code=K7QX` link that auto-fills and opens the code.
- 🧰 **Small conveniences** — Clear on both Send and Receive, one-click **Paste** from the clipboard in Receive, recent codes (last 5), and My Shares with copy, delete and clear-expired.
- 🎨 **Hand-drawn design** — paper & purple ink theme, fully responsive from 320 px phones up to wide desktops.
- 🪶 **Tiny stack** — Express + `multer` on the server, plain HTML/CSS/JS on the client. No framework, no bundler, no database.

## How it works

1. **Send** — pick Text / Code / File / Image, add an optional name, expiry, view limit, burn-after-read and password, then hit **Create share**.
2. **Share** — you get a 4-character code, QR code and link. Copy either and send it however you like.
3. **Receive** — type or paste the code (or open the `/?code=XXXX` link) and press **Fetch**. If the share is locked, enter the password inline. Read it, copy it or download it before it expires.

## Tech stack

| Layer | What it uses |
| --- | --- |
| Server | Node.js 20+, Express 4, Multer 2 |
| Storage | `data.json` (atomic writes) + `uploads/` (random file names) |
| Frontend | HTML, JavaScript modules and Tailwind CSS |
| CDN (optional) | highlight.js 11.9.0 (code highlighting), qrcode 1.5.1 (QR canvas) |
| Icons & fonts | Inline SVG icons, Google Fonts with system fallbacks |

If the CDNs are unreachable, the app still works: code is shown without highlighting, copy/download still work through the clipboard fallback, and everything else keeps functioning.

## Getting started

**Requirements:** [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/<your-username>/dropcode.git
cd dropcode
npm install
npm start
```

Open **http://localhost:3000**.

- `data.json` and `uploads/` are created automatically on first run.
- No environment variables or API keys are required.
- To use another port:

```bash
# macOS / Linux
PORT=4000 npm start

# Windows PowerShell
$env:PORT=4000; npm start
```

## API reference

All API errors return JSON `{ "error": "message" }` with an appropriate HTTP status.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Returns `{ "ok": true }`. |
| `POST` | `/api/share/text` | JSON body `{ text, expiryMinutes?, maxViews?, burnAfterRead?, password? }` → `201 { code, expiresAt, creatorToken }` |
| `POST` | `/api/share/file` | `multipart/form-data` with `file` and the same fields as strings → `201 { code, expiresAt, creatorToken }` |
| `GET` | `/api/share/:code` | Opens a share. Password-protected shares return `{ passwordRequired: true, type }` without counting a view. |
| `POST` | `/api/share/:code/unlock` | JSON body `{ password }` → same payload as opening a share. |
| `GET` | `/api/share/:code/download?token=…` | Downloads a file (`&preview=1` serves supported images inline). |
| `DELETE` | `/api/share/:code` | Deletes a share. Requires the `x-creator-token` header. |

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
  "expiresAt": "2026-12-25T11:00:00.000Z"
}
```

For file shares, `type` is `"file"`, `text` is `null`, `file` is `{ "name", "size", "mime" }`, and `accessToken` is required for `/download` (valid for 10 minutes).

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
| Rate limit | 30 requests per minute per IP for each group (create, open/unlock, download, delete) |

- **Expired shares** return `404` and are deleted. A background cleanup runs every 60 seconds.
- **Text shares** are deleted right after the response that reaches the view limit.
- **File shares** that reach their limit cannot be opened again, but the current access token can still preview or download for 10 minutes. A real download then deletes the share and its file (otherwise cleanup removes it when the token expires).
- **Blocked names** — custom file/image names are checked before upload; a name ending in a blocked extension (for example `virus.exe`) is rejected with a message and nothing is uploaded.

## Privacy & security

- **No accounts.** Anyone with the code (and password, if set) can open a share until it expires or hits its view limit.
- **Tokens are never stored in plain text.** Creator and access tokens are random hex values; only their SHA-256 hashes are kept in `data.json`.
- **Passwords** are hashed with `crypto.scryptSync` and a per-share random salt, and verified with `crypto.timingSafeEqual`.
- **Uploads stay private.** Files are stored in `uploads/` under random names and are only reachable through the API; `public/` is the only statically served folder.
- **Atomic storage.** `data.json` is written to a temp file and renamed into place. If it is ever unreadable at startup, it is moved to `data.json.backup-<timestamp>` and the server starts fresh.
- **Before exposing it to the public internet**, put it behind HTTPS (for example Caddy or Nginx) — the app itself serves plain HTTP.

## Project structure

```
dropcode/
  src/
    server.js          # entry point and cleanup timer
    app.js             # Express middleware, routers and static files
    config.js          # limits and root storage paths
    features/          # create, open, download, delete
    shared/            # storage, tokens, cleanup, rate limits and errors
    styles/            # Tailwind input and legacy CSS
  public/
    index.html
    app.css            # generated by npm run build
    js/
      main.js          # connects browser features
      features/        # send, receive, history
      shared/          # API and browser helpers
  tests/               # isolated API tests
  docs/
```

`npm start` builds CSS before starting Express. For development, run `npm run dev:css` and `npm run dev:server` in separate terminals. Run `npm test` to check the API with temporary storage.

Created at runtime and **git-ignored** (never commit these):

```
data.json                # live share metadata, password/token hashes
data.json.backup-*       # automatic backup if data.json is corrupted
uploads/                 # uploaded files
node_modules/            # dependencies (npm install recreates it)
*.log
```

## Deployment notes

- DropCode needs a normal Node.js host with a **writable persistent disk** for `data.json` and `uploads/` (a VPS, Render, Railway, Fly.io and similar work). Serverless platforms with ephemeral or read-only filesystems are not suitable.
- Set `PORT` if your host requires it. Everything runs in a single process, so run one instance per data directory.
- The rate limit is in-memory per IP and resets when the server restarts. When running behind a reverse proxy, requests may appear to come from the proxy's IP unless Express' `trust proxy` setting is configured.
- Back up `data.json` and `uploads/` together if you want to keep shares across redeploys.

## Contributing

Ideas, bug reports and pull requests are welcome — feel free to open an issue or fork the repo.

---

<div align="center">

**DropCode** — share anything with just 4 characters. ✨

</div>
