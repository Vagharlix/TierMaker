/**
 * Reading a user's list from AniList (public lists, by username: decision Q14) and resolving a
 * MyAnimeList export through AniList (decision Q15), which knows the MAL id of most works.
 */
import type { Category } from '#shared/types/tierlist'
import { aniListRequest, aniListToResult, categoryOf, MEDIA_SUMMARY_FIELDS, SourceError, uncoveredReason, type AniListMedia, type UncoveredReason } from '../search/anilist'
import { toMediaSummary } from '../search/merge'
import { sourceUrl } from '../providers'
import type { MalEntry } from './malXml'
import { normalizeStatus, type ImportEntry } from './plan'

export interface ImportProgress {
  done: number
  total?: number
  /** Seconds left before AniList accepts requests again. */
  waiting?: number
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

/** An AniList request that waits out the rate limit instead of failing (imports make many). */
async function patiently<T>(request: () => Promise<T>, report: (seconds: number) => void, signal?: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request()
    }
    catch (error) {
      if (!(error instanceof SourceError) || error.status !== 429 || attempt >= MAX_TRIES) throw error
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
 * Find the works of a MyAnimeList export on AniList, 50 per request. Works AniList does not
 * know, and works no tierlist can hold, are returned apart with their MAL title, so the user
 * can be told.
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
  const missing: MalEntry[] = []
  const uncovered: UncoveredWork[] = []
  for (const malEntry of unique) {
    const media = found.get(malEntry.malId)
    if (!media) {
      missing.push(malEntry)
      continue
    }
    const reason = uncoveredReason(media)
    if (reason) {
      uncovered.push({ title: malEntry.title, reason, url: sourceUrl({ provider: 'mal', id: malEntry.malId }, kind === 'anime' ? 'anime' : 'manga') })
      continue
    }
    const entry = toEntry(media, malEntry.status ?? 'completed', malEntry.score * 10)
    if (entry) entries.push(entry)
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
