import type { SearchResult } from '#shared/types/search'
import type { Category, ProviderId } from '#shared/types/tierlist'
import { fetchRoute } from '../details'
import { searchAniList, SourceError } from './anilist'
import { searchKitsu } from './kitsu'

export type SearchSource = Extract<ProviderId, 'anilist' | 'kitsu' | 'ranobedb' | 'mangaupdates'>

/**
 * Sources queried for a category, by priority (AniList first, decision Q12). Measured on hard
 * cases (Dec. 2026): AniList lists no Korean or Chinese web novel, MangaUpdates finds them and
 * the manhwa / manhua AniList lacks, Kitsu the anime only MyAnimeList lists (split seasons…).
 */
export function sourcesFor(category: Category): SearchSource[] {
  switch (category) {
    case 'anime': return ['anilist', 'kitsu']
    case 'manga':
    case 'manhwa': return ['anilist', 'mangaupdates']
    case 'novel': return ['anilist', 'ranobedb', 'mangaupdates']
  }
}

export function searchSource(source: SearchSource, category: Category, terms: string, signal?: AbortSignal): Promise<SearchResult[]> {
  switch (source) {
    case 'anilist':
      return searchAniList(category, terms, signal)
    case 'kitsu':
      return searchKitsu(category, terms, signal)
    case 'ranobedb':
      return fetchRoute<SearchResult[]>('/api/ranobedb/search', { q: terms }, signal)
    case 'mangaupdates':
      return fetchRoute<SearchResult[]>('/api/mangaupdates/search', { q: terms, category }, signal)
  }
}

/** A short, readable reason for a failed source. */
export function sourceErrorMessage(name: string, error: unknown): string {
  if (error instanceof SourceError) {
    if (error.status === 429 || error.status === 503) {
      return error.retryAfter
        ? `${name} is busy, try again in ${error.retryAfter} s.`
        : `${name} is busy, try again in a moment.`
    }
    if (error.status === 0) return `${name} could not be reached.`
  }
  return `${name} did not answer.`
}
