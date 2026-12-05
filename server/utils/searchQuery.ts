import { createError, getQuery, getRouterParam, type H3Event } from 'h3'

/** The `q` query parameter, trimmed and bounded. */
export function searchTerm(event: H3Event): string {
  const raw = getQuery(event).q
  const q = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
  if (q.length < 2 || q.length > 100) {
    throw createError({ statusCode: 400, statusMessage: 'Search terms must be 2 to 100 characters long' })
  }
  return q
}

/** A numeric id route parameter. */
export function numericId(event: H3Event, name = 'id'): string {
  const id = getRouterParam(event, name) ?? ''
  if (!/^\d{1,20}$/.test(id)) throw createError({ statusCode: 400, statusMessage: 'Invalid id' })
  return id
}
