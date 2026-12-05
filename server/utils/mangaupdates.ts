import type { MediaDetails, SearchResult } from '#shared/types/search'
import { plainText, stripFormatSuffix } from '#shared/utils/text'

export const MU_API = 'https://api.mangaupdates.com/v1'

/** The subset of a MangaUpdates series record we read (search hits and series pages share it). */
export interface MuRecord {
  series_id: number | string
  title: string
  url?: string
  description?: string | null
  image?: { url?: { original?: string | null, thumb?: string | null } | null } | null
  type?: string | null
  year?: string | number | null
  genres?: { genre: string }[] | null
  associated?: { title: string }[] | null
  status?: string | null
  completed?: boolean | string | null
}

export interface MuSearchResponse {
  results?: { record: MuRecord, hit_title?: string }[]
}

function parseYear(value: MuRecord['year']): number | undefined {
  const year = Number(value)
  return Number.isInteger(year) && year > 1800 && year < 3000 ? year : undefined
}

/**
 * MangaUpdates descriptions end with Markdown link blocks ("**Original Novel:** [Qidian](…)",
 * "**Official Translations:** …"). Keep the synopsis only.
 */
export function muDescription(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined
  const cut = raw.search(/\n\s*\*\*(?:Original|Official|Raw|Links?|Note|Source|Translations?)\b[^*]*:?\*\*/i)
  const synopsis = (cut > 0 ? raw.slice(0, cut) : raw)
    .split(/\n\s*\n/)
    // Drop blocks made of links only ("[Original Web Novel](…)") and bracketed notes.
    .filter(block => block.replace(/\[[^\]]*\]\([^)]*\)/g, '').replace(/[\s,:;|/-]/g, '') !== '')
    .filter(block => !/^\s*\[[^\]]*\]\s*$/.test(block))
    .join('\n\n')
  return plainText(synopsis) || undefined
}

/** A MangaUpdates series as a search result. We only query MangaUpdates for novels. */
export function muToResult(record: MuRecord, hitTitle?: string): SearchResult {
  const details = muToDetails(record)
  const title = stripFormatSuffix(record.title)
  const altTitles = [hitTitle, ...(record.associated ?? []).map(entry => entry.title)]
    .filter((value): value is string => !!value)
    .map(stripFormatSuffix)
    .filter(value => value !== title)
  return {
    ref: { provider: 'mangaupdates', id: String(record.series_id) },
    crossRefs: [],
    category: 'novel',
    title: { fallback: title, romaji: title },
    coverUrl: record.image?.url?.original ?? '',
    format: record.type ?? 'Novel',
    year: parseYear(record.year),
    isAdult: (record.genres ?? []).some(entry => entry.genre === 'Hentai' || entry.genre === 'Adult'),
    altTitles: [...new Set(altTitles)],
    details,
  }
}

export function muToDetails(record: MuRecord): MediaDetails {
  const facts: string[] = []
  const status = record.status?.split('\n')[0]?.trim()
  if (status) facts.push(plainText(status, 120))
  return {
    description: muDescription(record.description),
    genres: (record.genres ?? []).map(entry => entry.genre),
    siteUrl: record.url,
    crossRefs: [],
    altTitles: (record.associated ?? []).map(entry => entry.title),
    facts,
  }
}
