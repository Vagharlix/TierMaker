import type { SearchResult } from '#shared/types/search'

const SEARCH_LIMIT = 10

const searchNovels = defineCachedFunction(async (q: string): Promise<SearchResult[]> => {
  const data = await upstreamJson(`${MU_API}/series/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ search: q, type: ['Novel'], perpage: SEARCH_LIMIT }),
  }) as MuSearchResponse
  return (data.results ?? []).map(hit => muToResult(hit.record, hit.hit_title))
}, { name: 'mu-search', maxAge: 60 * 60, getKey: (q: string) => q.toLowerCase() })

/** Novels on MangaUpdates matching `q` (MangaUpdates does not send CORS headers, hence this route). */
export default defineEventHandler(event => searchNovels(searchTerm(event)))
