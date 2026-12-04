import type { MediaDetails } from '#shared/types/search'

const seriesDetails = defineCachedFunction(async (id: string): Promise<MediaDetails> => {
  const data = await upstreamJson(`${RANOBEDB_API}/series/${id}`) as { series: RdSeries }
  return rdToDetails(data.series)
}, { name: 'ranobedb-series', maxAge: 24 * 60 * 60, getKey: (id: string) => id })

export default defineEventHandler(event => seriesDetails(numericId(event)))
