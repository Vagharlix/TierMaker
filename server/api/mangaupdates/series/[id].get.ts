import type { MediaDetails } from '#shared/types/search'

const seriesDetails = defineCachedFunction(async (id: string): Promise<MediaDetails> => {
  return muToDetails(await upstreamJson(`${MU_API}/series/${id}`) as MuRecord)
}, { name: 'mu-series', maxAge: 24 * 60 * 60, getKey: (id: string) => id })

export default defineEventHandler(event => seriesDetails(numericId(event)))
