/**
 * Cover image hosts.
 *
 * Measured on 2026-12-03: the AniList and MAL CDNs send CORS headers, so their images can be
 * drawn on a <canvas> and exported. MangaUpdates and RanobeDB do not, so their images go
 * through our own `/api/img` proxy.
 */
export const DIRECT_CORS_HOSTS: readonly string[] = ['s4.anilist.co', 'cdn.myanimelist.net']

export const PROXY_ALLOWED_HOSTS: readonly string[] = [
  ...DIRECT_CORS_HOSTS,
  'cdn.mangaupdates.com',
  'images.ranobedb.org',
  'media.kitsu.app',
]

export const IMAGE_PROXY_PATH = '/api/img'

function parseHttpsUrl(raw: string): URL | null {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' ? url : null
  }
  catch {
    return null
  }
}

/** True when `/api/img` may fetch this URL: HTTPS, default port, no credentials, allowed host. */
export function isProxyAllowed(raw: string): boolean {
  const url = parseHttpsUrl(raw)
  if (!url || url.username || url.password || url.port) return false
  return PROXY_ALLOWED_HOSTS.includes(url.hostname)
}

/** URL to put in <img src> / load into a canvas for a given cover. */
export function coverSrc(raw: string): string {
  const url = parseHttpsUrl(raw)
  if (url && DIRECT_CORS_HOSTS.includes(url.hostname)) return url.href
  if (isProxyAllowed(raw)) return `${IMAGE_PROXY_PATH}?url=${encodeURIComponent(raw)}`
  // Unknown host: returned as is. It displays, but taints a canvas (export falls back to a placeholder).
  return raw
}

/**
 * True when the image at `coverSrc(raw)` is served with CORS headers, so it can be loaded with
 * `crossorigin="anonymous"` and drawn on a canvas without tainting it.
 */
export function isCanvasSafe(raw: string): boolean {
  return isProxyAllowed(raw)
}
