# TierMaker

Personal tierlists for anime, manga, manhwa / manhua / webtoons and light / web novels.
No account: lists live in the browser and are exported as PNG or as a re-importable file.

> Working name. Phase 0 (technical prototype): tier editor with drag and drop, keyboard
> moves, PNG export and the cover image proxy. Search, imports and persistence come next.

## Stack

Nuxt 4 (Vue 3, TypeScript strict) · Nuxt UI 4 · Pinia · vue-draggable-plus (SortableJS) ·
Nitro `node-server` · Vitest · Playwright.

## Development

Requires Node 22 (≥ 22.22.3) or 24, and pnpm through Corepack.

```bash
corepack enable
pnpm install
pnpm dev            # http://localhost:3000, editor at /editor ("Load sample" fills it)
```

Checks:

```bash
pnpm lint
pnpm typecheck      # app, server and tests
pnpm test           # unit tests (Vitest)
pnpm test:e2e       # browser tests (Playwright, Chromium); starts `nuxt dev` unless one runs
```

`E2E_PORT=3100 pnpm test:e2e` runs the browser tests against a server already listening on
that port (for example the Docker container below). Covers are served by the tests
themselves, so they need no network.

## Docker

```bash
docker compose up -d --build   # http://localhost:3000
```

The image only contains the Nitro output and runs as the `node` user. `/app/.data` holds the
cover image cache of `/api/img` (30 days); `compose.yaml` keeps it in a named volume.

## Server routes

| Route | Purpose |
| --- | --- |
| `GET /api/img?url=` | Cover proxy for CDNs without CORS headers (MangaUpdates, RanobeDB), so covers can be drawn on the export canvas. Allow-listed hosts only, raster images ≤ 5 MB, cached on disk. |

## Data sources and credits

AniList (anime, manga, manhwa, light novels), MangaUpdates (web novels), RanobeDB
(light novels), MyAnimeList (list import). Exported images credit the sources whose covers
they contain.
