import type { SearchResult } from '#shared/types/search'
import type { Category, ProviderId } from '#shared/types/tierlist'
import { fetchRoute } from '../details'
import { searchAniList, SourceError } from './anilist'

export type SearchSource = Extract<ProviderId, 'anilist' | 'ranobedb' | 'mangaupdates'>

/** Sources queried for a category, by priority (AniList first, decision Q12). */
export function sourcesFor(category: Category): SearchSource[] {
  return category === 'novel' ? ['anilist', 'ranobedb', 'mangaupdates'] : ['anilist']
}

export function searchSource(source: SearchSource, category: Category, terms: string, signal?: AbortSignal): Promise<SearchResult[]> {
  switch (source) {
    case 'anilist':
      return searchAniList(category, terms, signal)
    case 'ranobedb':
      return fetchRoute<SearchResult[]>('/api/ranobedb/search', { q: terms }, signal)
    case 'mangaupdates':
      return fetchRoute<SearchResult[]>('/api/mangaupdates/search', { q: terms }, signal)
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
