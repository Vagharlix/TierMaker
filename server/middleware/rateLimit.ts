/** Per-visitor limits on our API routes (cf. server/utils/rateLimit.ts). Pages are not limited. */
export default defineEventHandler((event) => {
  const path = event.path
  if (!path.startsWith('/api/')) return
  limitRate(event, 'api')
  if (path.startsWith('/api/mangaupdates/') || path.startsWith('/api/ranobedb/')) limitRate(event, 'search')
})
