/**
 * Reading a user's list from AniList (public lists, by username: decision Q14) and resolving a
 * MyAnimeList export (decision Q15): through AniList, which knows the MAL id of most works, then
 * Kitsu (MAL ids too), then MangaUpdates by exact title for what is left.
 */
import type { SearchResult } from '#shared/types/search'
import type { Category } from '#shared/types/tierlist'
import { fetchRoute } from '../details'
import { aniListRequest, aniListToResult, categoryOf, MEDIA_SUMMARY_FIELDS, SourceError, uncoveredReason, type AniListMedia, type UncoveredReason } from '../search/anilist'
import { kitsuByMalIds, kitsuCategory, kitsuToResult, kitsuUncoveredReason } from '../search/kitsu'
import { exactTitleMatch, toMediaSummary } from '../search/merge'
import { sourceUrl } from '../providers'
import type { MalEntry } from './malXml'
import { normalizeStatus, type ImportEntry } from './plan'

export interface ImportProgress {
  done: number
  total?: number
  /** Seconds left before AniList accepts requests again. */
  waiting?: number
  /** Where the works AniList lacks are being looked for. */
  stage?: 'kitsu' | 'mangaupdates'
}

type Report = (progress: ImportProgress) => void

/** A work of the user's list that no tierlist can hold, named in the review so it does not vanish. */
export interface UncoveredWork {
  title: string
  reason: UncoveredReason
  url: string | null
}

const MAX_TRIES = 6

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    }, { once: true })
  })
}

/**
 * A request that waits out a rate limit instead of failing (imports make many): AniList's, or our
 * server's when it says a source is busy (503) or this visitor asks too much (429).
 */
async function patiently<T>(request: () => Promise<T>, report: (seconds: number) => void, signal?: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request()
    }
    catch (error) {
      if (!(error instanceof SourceError) || (error.status !== 429 && error.status !== 503) || attempt >= MAX_TRIES) throw error
      const seconds = error.retryAfter ?? 60
      for (let left = seconds; left > 0; left--) {
        report(left)
        await sleep(1000, signal)
      }
    }
  }
}

/** The AniList list type holding a category. */
export function aniListTypeOf(category: Category): 'ANIME' | 'MANGA' {
  return category === 'anime' ? 'ANIME' : 'MANGA'
}

function toEntry(media: AniListMedia, status: string, score: number | null | undefined): ImportEntry | null {
  const category = categoryOf(media)
  const normalized = normalizeStatus(status)
  if (!category || !normalized) return null
  return {
    media: toMediaSummary(aniListToResult(media, category)),
    score: score && score > 0 ? Math.min(100, Math.round(score)) : null,
    status: normalized,
  }
}

interface ListCollection {
  MediaListCollection: {
    hasNextChunk: boolean
    lists: { entries: { status: string, score: number | null, media: AniListMedia }[] }[]
  }
}

const PER_CHUNK = 500
const MAX_CHUNKS = 40

/** Every work of a public AniList list, once each (custom lists repeat entries). */
export async function fetchAniListEntries(
  userName: string,
  type: 'ANIME' | 'MANGA',
  report: Report,
  signal?: AbortSignal,
): Promise<{ entries: ImportEntry[], uncovered: UncoveredWork[] }> {
  const query = `query ($userName: String, $type: MediaType, $chunk: Int) {
    MediaListCollection(userName: $userName, type: $type, chunk: $chunk, perChunk: ${PER_CHUNK}) {
      hasNextChunk
      lists { entries { status score(format: POINT_100) media { ${MEDIA_SUMMARY_FIELDS} } } }
    }
  }`
  const entries = new Map<number, ImportEntry>()
  const uncovered = new Map<number, UncoveredWork>()
  for (let chunk = 1; chunk <= MAX_CHUNKS; chunk++) {
    const data = await patiently(
      () => aniListRequest<ListCollection>(query, { userName, type, chunk }, signal),
      waiting => report({ done: entries.size, waiting }),
      signal,
    )
    for (const list of data.MediaListCollection.lists) {
      for (const entry of list.entries) {
        const { media } = entry
        if (entries.has(media.id) || uncovered.has(media.id)) continue
        const reason = uncoveredReason(media)
        if (reason) {
          const title = media.title?.english || media.title?.romaji || media.title?.native || `AniList #${media.id}`
          uncovered.set(media.id, { title, reason, url: sourceUrl({ provider: 'anilist', id: String(media.id) }, type === 'ANIME' ? 'anime' : 'manga') })
          continue
        }
        const converted = toEntry(media, entry.status, entry.score)
        if (converted) entries.set(media.id, converted)
      }
    }
    report({ done: entries.size })
    if (!data.MediaListCollection.hasNextChunk) break
  }
  return { entries: [...entries.values()], uncovered: [...uncovered.values()] }
}

const BATCH = 50
/**
 * Title lookups on MangaUpdates go through our server, which lets one visitor make about 30 a
 * minute: past that, the import waits and goes on. The cap only bounds the wait (about 7 min).
 */
const MAX_TITLE_LOOKUPS = 200

function entryFrom(result: SearchResult, status: string, score: number): ImportEntry | null {
  const normalized = normalizeStatus(status)
  if (!normalized) return null
  return { media: toMediaSummary(result), score: score > 0 ? Math.min(100, Math.round(score)) : null, status: normalized }
}

/**
 * Find the works of a MyAnimeList export: on AniList by MAL id (50 per request), then on Kitsu
 * by MAL id, then, for a manga export, on MangaUpdates by exact title (MAL ids are unknown
 * there). Works none of them finds, and works no tierlist can hold, are returned apart with
 * their MAL title, so the user can be told. Kitsu and MangaUpdates failing only leaves more
 * works missing.
 */
export async function resolveMalEntries(
  kind: 'anime' | 'manga',
  malEntries: MalEntry[],
  report: Report,
  signal?: AbortSignal,
): Promise<{ entries: ImportEntry[], missing: MalEntry[], uncovered: UncoveredWork[] }> {
  const query = `query ($ids: [Int], $type: MediaType) {
    Page(perPage: ${BATCH}) { media(idMal_in: $ids, type: $type) { ${MEDIA_SUMMARY_FIELDS} } }
  }`
  const type = kind === 'anime' ? 'ANIME' : 'MANGA'
  const unique = [...new Map(malEntries.map(entry => [entry.malId, entry])).values()]
  const found = new Map<string, AniListMedia>()
  for (let start = 0; start < unique.length; start += BATCH) {
    const ids = unique.slice(start, start + BATCH).map(entry => Number(entry.malId))
    const data = await patiently(
      () => aniListRequest<{ Page: { media: AniListMedia[] } }>(query, { ids, type }, signal),
      waiting => report({ done: start, total: unique.length, waiting }),
      signal,
    )
    for (const media of data.Page.media) {
      if (media.idMal) found.set(String(media.idMal), media)
    }
    report({ done: Math.min(start + BATCH, unique.length), total: unique.length })
  }
  const entries: ImportEntry[] = []
  const uncovered: UncoveredWork[] = []
  /** Works placed so far, with their alternative titles, to tell title matches apart. */
  const known: SearchResult[] = []
  const malUrl = (malEntry: MalEntry) => sourceUrl({ provider: 'mal', id: malEntry.malId }, kind)
  const place = (malEntry: MalEntry, result: SearchResult) => {
    known.push(result)
    const entry = entryFrom(result, malEntry.status ?? 'completed', malEntry.score * 10)
    if (entry) entries.push(entry)
  }

  let missing: MalEntry[] = []
  for (const malEntry of unique) {
    const media = found.get(malEntry.malId)
    if (!media) {
      missing.push(malEntry)
      continue
    }
    const reason = uncoveredReason(media)
    if (reason) uncovered.push({ title: malEntry.title, reason, url: malUrl(malEntry) })
    else place(malEntry, aniListToResult(media, categoryOf(media)!))
  }

  if (missing.length) {
    report({ done: unique.length - missing.length, total: unique.length, stage: 'kitsu' })
    const onKitsu = await kitsuByMalIds(kind, missing.map(entry => entry.malId), signal).catch((error) => {
      if (signal?.aborted) throw error
      return new Map()
    })
    missing = missing.filter((malEntry) => {
      const media = onKitsu.get(malEntry.malId)
      if (!media) return true
      const category = kitsuCategory(media)
      const reason = kitsuUncoveredReason(media)
      if (reason || !category) uncovered.push({ title: malEntry.title, reason: reason ?? 'region', url: malUrl(malEntry) })
      else place(malEntry, kitsuToResult(media, category, media.included))
      return false
    })
  }

  if (kind === 'manga' && missing.length) {
    report({ done: unique.length - missing.length, total: unique.length, stage: 'mangaupdates' })
    const lookups = missing.filter(entry => entry.title.trim().length >= 2).slice(0, MAX_TITLE_LOOKUPS)
    const placed = new Set<string>()
    for (const malEntry of lookups) {
      let candidates: SearchResult[]
      try {
        candidates = await patiently(
          () => fetchRoute<SearchResult[]>('/api/mangaupdates/search', { q: malEntry.title.slice(0, 100), category: 'any' }, signal),
          waiting => report({ done: unique.length - missing.length + placed.size, total: unique.length, stage: 'mangaupdates', waiting }),
          signal,
        )
      }
      catch (error) {
        if (signal?.aborted) throw error
        break
      }
      const match = exactTitleMatch(malEntry.title, candidates, known)
      if (match) {
        place(malEntry, match)
        placed.add(malEntry.malId)
        report({ done: unique.length - missing.length + placed.size, total: unique.length, stage: 'mangaupdates' })
      }
    }
    missing = missing.filter(entry => !placed.has(entry.malId))
  }
  return { entries, missing, uncovered }
}

/** Readable reason for a failed import request. */
export function importErrorMessage(error: unknown, userName?: string): string {
  if (error instanceof SourceError) {
    if (error.status === 404 && userName) return `No AniList user is called “${userName}”.`
    if (/private/i.test(error.message)) return 'This AniList list is private. Only public lists can be imported.'
    if (error.status === 429) return 'AniList is busy. Try again in a minute.'
    if (error.status === 0) return 'AniList could not be reached. Check your connection.'
    return `AniList refused the request: ${error.message}`
  }
  return error instanceof Error ? error.message : String(error)
}
