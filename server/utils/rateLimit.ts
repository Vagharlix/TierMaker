import type { H3Event } from 'h3'

export interface RateRule {
  /** Requests allowed in a burst. */
  capacity: number
  /** Requests allowed per minute once the burst is spent. */
  perMinute: number
}

export interface RateBucket {
  tokens: number
  updated: number
}

/**
 * Limits per visitor (IP address). Generous for a person using the site, tight enough that one
 * visitor cannot use up the sources' budgets (cf. upstream.ts) or fill the image cache.
 */
export const RATE_RULES = {
  /** Every /api request but covers (searches, work pages, icons). */
  api: { capacity: 1000, perMinute: 600 },
  /** MangaUpdates and RanobeDB routes: at most about half of their budget per minute. */
  search: { capacity: 40, perMinute: 30 },
  /**
   * Covers fetched from a CDN by /api/img (cache misses; cached covers are not limited). The burst
   * lets the PNG export of a 2,000-work list fetch every cover at once.
   */
  imageFetch: { capacity: 2000, perMinute: 300 },
} satisfies Record<string, RateRule>

export type RateRuleName = keyof typeof RATE_RULES

/**
 * PURE. Token bucket: refills `bucket` for the time elapsed, then takes one token. Returns 0 when
 * the request may go on, otherwise the number of seconds before it may.
 */
export function takeToken(bucket: RateBucket, rule: RateRule, now: number): number {
  const elapsed = Math.max(0, now - bucket.updated)
  bucket.tokens = Math.min(rule.capacity, bucket.tokens + elapsed * rule.perMinute / 60_000)
  bucket.updated = now
  if (bucket.tokens >= 1) {
    bucket.tokens -= 1
    return 0
  }
  return Math.max(1, Math.ceil((1 - bucket.tokens) * 60 / rule.perMinute))
}

const MAX_BUCKETS = 20_000
const buckets = new Map<string, RateBucket>()

/** Forget the visitors whose bucket has refilled: they are back where a new visitor starts. */
function pruneBuckets(now: number) {
  for (const [key, bucket] of buckets) {
    const rule = RATE_RULES[key.slice(0, key.indexOf(':')) as RateRuleName]
    if (bucket.tokens + (now - bucket.updated) * rule.perMinute / 60_000 >= rule.capacity) buckets.delete(key)
  }
  // Still full: too many addresses at once. Start over rather than grow without limit.
  if (buckets.size >= MAX_BUCKETS) buckets.clear()
}

/**
 * The visitor's IP address. Behind a reverse proxy (Caddy), set `NUXT_TRUST_PROXY=true` so the
 * address it forwards is used; never when the port is reachable directly, as the header could be forged.
 */
function clientIp(event: H3Event): string {
  const trustProxy = String(useRuntimeConfig(event).trustProxy) === 'true'
  return getRequestIP(event, { xForwardedFor: trustProxy }) ?? 'unknown'
}

/** Throw a 429 (with `Retry-After`) when this visitor has used up the rule's budget. */
export function limitRate(event: H3Event, name: RateRuleName): void {
  const rule = RATE_RULES[name]
  const key = `${name}:${clientIp(event)}`
  const now = Date.now()
  let bucket = buckets.get(key)
  if (!bucket) {
    if (buckets.size >= MAX_BUCKETS) pruneBuckets(now)
    bucket = { tokens: rule.capacity, updated: now }
    buckets.set(key, bucket)
  }
  const wait = takeToken(bucket, rule, now)
  if (wait > 0) {
    setResponseHeader(event, 'Retry-After', wait)
    throw createError({ statusCode: 429, statusMessage: 'Too many requests', data: { retryAfter: wait } })
  }
}
