# DropCode: Project Structure

A feature-wise layout with one entry point (`src/server.js`), a vanilla JS frontend and Tailwind CSS.

## Folder structure

```text
dropcode/
├── src/
│   ├── server.js                   # single entry point
│   ├── app.js                      # middleware, routes, static files
│   ├── config.js                   # limits, TTLs, paths
│   ├── features/
│   │   ├── create/                 # share text and files
│   │   │   ├── create.routes.js
│   │   │   ├── create.service.js
│   │   │   ├── create.validate.js
│   │   │   └── upload.js
│   │   ├── open/                   # open and password unlock
│   │   │   ├── open.routes.js
│   │   │   └── open.service.js
│   │   ├── download/
│   │   │   └── download.routes.js
│   │   └── delete/
│   │       └── delete.routes.js
│   ├── shared/
│   │   ├── share.js                # lookup, expiry, view limit, delete
│   │   ├── accessTokens.js
│   │   ├── dataStore.js            # data.json
│   │   ├── fileStore.js            # uploads/
│   │   ├── cleanup.js
│   │   ├── rateLimit.js
│   │   ├── errorHandler.js
│   │   ├── httpError.js
│   │   └── crypto.js
│   └── styles/
│       ├── input.css               # Tailwind imports
│       └── legacy.css              # old style.css, shrinks over time
├── public/
│   ├── index.html
│   ├── app.css                     # generated, git-ignored
│   └── js/
│       ├── main.js
│       ├── features/
│       │   ├── send/               # editor.js, filePicker.js, options.js, submit.js, success.js
│       │   ├── receive/            # codeInput.js, password.js, open.js, viewer.js
│       │   └── history/            # myShares.js, recentCodes.js
│       └── shared/                 # api.js, config.js, format.js, icons.js,
│                                   # toast.js, clipboard.js, qr.js
├── tests/                          # create, open, download, delete
├── docs/
├── uploads/                        # runtime, git-ignored
├── data.json                       # runtime, git-ignored
├── package.json
├── .gitignore
└── README.md
```

## Architecture

```mermaid
flowchart TD
    subgraph Browser["Browser (public/)"]
        main["main.js"] --> send["features/send"]
        main --> receive["features/receive"]
        main --> history["features/history"]
        send --> api["shared/api.js"]
        receive --> api
        history --> api
    end

    subgraph Server["Server (src/)"]
        entry["server.js"] --> app["app.js"]
        app --> create["features/create"]
        app --> open["features/open"]
        app --> download["features/download"]
        app --> del["features/delete"]
        create --> shared["shared/"]
        open --> shared
        download --> shared
        del --> shared
    end

    api -->|"/api/share"| app
    shared --> data[("data.json")]
    shared --> uploads[("uploads/")]
```

**Import rule:** a feature may import from `shared/`, but not from another feature. When features need to talk to each other, `main.js` connects them.

## Request flows

### Create a share

```mermaid
sequenceDiagram
    participant B as Browser
    participant C as create
    participant S as shared
    B->>C: POST /api/share/text or /file
    C->>C: Validate input and file type
    C->>S: Hash password and save share
    S-->>C: Share record
    C-->>B: code, expiresAt, creatorToken
```

### Open and download

```mermaid
sequenceDiagram
    participant B as Browser
    participant O as open
    participant D as download
    participant S as shared
    B->>O: GET /api/share/:code
    O->>S: Look up share
    alt Password protected
        O-->>B: passwordRequired
        B->>O: POST /api/share/:code/unlock
    end
    O->>S: Count view
    O-->>B: Text, or file info with accessToken
    opt File share
        B->>D: GET /api/share/:code/download?token=...
        D->>S: Check token
        D-->>B: File
    end
```

### Delete a share

```mermaid
sequenceDiagram
    participant B as Browser
    participant D as delete
    participant S as shared
    B->>D: DELETE /api/share/:code with x-creator-token
    D->>S: Verify token and remove share
    D-->>B: ok
```

## Migration order

```mermaid
flowchart LR
    A["1. API tests"] --> B["2. Split backend"]
    B --> C["3. Add Tailwind"]
    C --> D["4. Split frontend JS"]
    D --> E["5. Move styles to utilities"]
```

## Setup notes

- Use Node 20 or newer.
- Install Tailwind with `npm i tailwindcss @tailwindcss/cli`.
- In `index.html`, load `/app.css` and use `<script type="module" src="/js/main.js"></script>`.
- Keep `data.json` and `uploads/` at the project root when `server.js` moves into `src/`.
- Add `public/app.css` and `data.json*` to `.gitignore`.
- Update the README's "no build step" claim and project structure.

`input.css`:

```css
@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities);
@import "./legacy.css" layer(components);
@source "../../public";
```

`package.json` scripts:

```json
"scripts": {
  "build": "tailwindcss -i src/styles/input.css -o public/app.css --minify",
  "prestart": "npm run build",
  "start": "node src/server.js",
  "dev:css": "tailwindcss -i src/styles/input.css -o public/app.css --watch",
  "dev:server": "node --watch src/server.js",
  "test": "node --test"
}
```

## Route protections



- Create, open/unlock, download and delete each have a separate per-IP rate limit.
- Download and delete return the same 404 response for unknown codes and invalid tokens.
