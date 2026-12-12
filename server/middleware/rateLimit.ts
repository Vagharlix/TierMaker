/**
 * Per-visitor limits on our API routes (cf. server/utils/rateLimit.ts). Pages are not limited, nor
 * covers already in the cache: /api/img counts only the covers it must fetch from a CDN.
 */
export default defineEventHandler((event) => {
  const path = event.path
  if (!path.startsWith('/api/') || path.startsWith('/api/img?')) return
  limitRate(event, 'api')
  if (path.startsWith('/api/mangaupdates/') || path.startsWith('/api/ranobedb/')) limitRate(event, 'search')
})
