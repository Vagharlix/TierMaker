# Deployment

TierMaker is one Docker image, `ghcr.io/vagharlix/tiermaker`, for `linux/amd64` and `linux/arm64`. It needs no database and no secret: visitors' lists are saved in their own browsers. The server serves the site, relays MangaUpdates and RanobeDB requests (they cannot be called from a browser), and keeps a cache of cover images.

## Docker

```bash
docker run -d --name tiermaker -p 3000:3000 -v tiermaker-data:/app/.data --restart unless-stopped ghcr.io/vagharlix/tiermaker:latest
```

The site is then on port 3000. The image runs as the unprivileged `node` user and has a health check.

| Setting | Default | |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on inside the container. |
| `/app/.data` | volume | Cover image cache (`img-cache/`, 30 days). Can be deleted at any time. |

## Docker Compose with HTTPS (Caddy)

[`deploy/`](../deploy) holds a ready-made setup: TierMaker behind [Caddy](https://caddyserver.com), which obtains and renews a Let's Encrypt certificate by itself.

1. Point a DNS record (for example `tierlists.example.com`) at the server, with ports 80 and 443 open.
2. Copy `deploy/compose.yaml` and `deploy/Caddyfile` to the server, and put your domain in the `Caddyfile`.
3. Start it:

   ```bash
   docker compose up -d
   ```

Behind another reverse proxy (nginx, Traefik…), forward the domain to port 3000 of the container; nothing else is needed.

Without a domain, the site also works over plain HTTP on a local network (`http://server-ip:3000`). Browsers are then more likely to evict saved lists when space runs low, so visitors should export the lists they care about.

## Updates

Each release publishes the tags `X.Y.Z`, `X.Y` and `latest`. To update:

```bash
docker compose pull
docker compose up -d
```

or, without Compose, `docker pull` the new tag and recreate the container with the same volume. Nothing is migrated on the server: lists stay in browsers, and their format is checked and repaired when they are opened.

Pin a version (`ghcr.io/vagharlix/tiermaker:0.1.0`) instead of `latest` to update only when you choose.

## Load on the sources

Searches and imports reach AniList and Kitsu directly from each visitor's browser, so AniList's rate limit (about 30 requests a minute) applies per visitor. MangaUpdates and RanobeDB requests go through the server, which caches them (searches for an hour, work pages for a day) and stays under 60 requests a minute per source; above that, visitors are asked to try again a moment later.

The data sources are free and run by volunteers: TierMaker is meant for personal use and small groups of friends, not for a public service with heavy traffic. RanobeDB data is under the Open Database License, for non-commercial use.
