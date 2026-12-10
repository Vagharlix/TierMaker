# Development

## Project layout

```
TierMaker/
├── app/                   Nuxt 4 front end (Vue 3, Nuxt UI, Tailwind 4, Pinia)
│   ├── pages/             home, about, the library (/lists) and the editor (/lists/:id)
│   ├── components/        tiers and covers, search, import, library cards
│   ├── stores/            the open tierlist: moves, autosave, announcements for screen readers
│   └── utils/             pure, tested logic: list operations, search merge, import plan,
│                          PNG / CSV export; IndexedDB storage (Dexie)
├── shared/                types, the list schema (Zod) and helpers used by app and server
├── server/                Nitro routes: cover proxy, MangaUpdates and RanobeDB search and details
├── tests/
│   ├── unit/              Vitest
│   └── e2e/               Playwright (Chromium), desktop and an emulated phone, no network
├── scripts/               README screenshots
├── deploy/                Docker Compose + Caddy example
└── .github/workflows/     checks, e2e, release
```

[`CLAUDE.md`](../CLAUDE.md) holds the detailed notes (in French): data sources, product decisions, pitfalls.

## Requirements

- Node.js 22 (22.22.3 or newer) or 24, with pnpm through Corepack (`corepack enable`).
- Docker, to build the image.

## Run

```bash
pnpm install
pnpm dev                      # http://localhost:3000
```

The lists of the development site live in the browser like on any instance (*My tierlists*, *Try the sample* when it is empty).

## Test

```bash
pnpm lint                     # ESLint
pnpm typecheck                # app, server and tests, must stay at 0 errors
pnpm test                     # Vitest
pnpm test:e2e                 # Playwright; starts `nuxt dev` unless a server already listens
```

The browser tests serve covers and answer AniList, Kitsu, MangaUpdates and RanobeDB themselves, so they need no network. Variants:

```bash
E2E_PREVIEW=1 pnpm test:e2e   # against the production build (run `pnpm build` first), like the CI
E2E_PORT=3100 pnpm test:e2e   # against a server already running on that port
E2E_LIVE=1 pnpm test:e2e -g "real image CDNs"   # against the real cover CDNs
pnpm exec playwright test -g "import"           # a single test
```

GitHub Actions runs `checks` (lint, typecheck, unit tests, build, Docker image) and `e2e` on every pull request and push to `dev`. Pull requests target `dev`.

## Docker

```bash
docker compose up -d --build  # builds the image locally, http://localhost:3000
```

## Releases

1. Bump `version` in `package.json`.
2. Write the notes of the new version in `.github/release-notes.md` (sections `### Added`, `### Changed`, `### Fixed`, one line per change).
3. Merge into `dev`. The *Release* workflow sees the notes change, builds the image for `linux/amd64` and `linux/arm64`, pushes it to `ghcr.io/vagharlix/tiermaker` (`X.Y.Z`, `X.Y`, `latest`) and publishes a GitHub Release tagged `vX.Y.Z`, with [`release-install.md`](../.github/release-install.md) at the bottom. A version that is already released is skipped.

A pushed `v*` tag, or a manual run from the Actions tab, publishes a release the same way (a `-beta.N` version is a pre-release, without the `latest` tag).

The image must be public for `docker pull` to work without signing in: after the very first release, check the package's visibility in its settings on GitHub (*Packages → tiermaker → Package settings*).

## README screenshots

`scripts/readme-screens.mjs` drives a running server with real data (a made-up MyAnimeList export of well-known series, real searches) and saves the images of `docs/assets/`:

```bash
pnpm build
node .output/server/index.mjs &
node scripts/readme-screens.mjs   # BASE_URL=http://localhost:3000 OUT_DIR=docs/assets
```

It needs the network: AniList, Kitsu, RanobeDB, MangaUpdates and their covers.
