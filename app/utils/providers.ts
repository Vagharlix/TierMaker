import type { Category, ExternalRef, ProviderId } from '#shared/types/tierlist'

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  anilist: 'AniList',
  mal: 'MyAnimeList',
  mangaupdates: 'MangaUpdates',
  ranobedb: 'RanobeDB',
  kitsu: 'Kitsu',
  custom: 'Custom',
}

/** Page of the work on its provider's site, or null when there is none. */
export function sourceUrl(ref: ExternalRef, category: Category): string | null {
  switch (ref.provider) {
    case 'anilist':
      return `https://anilist.co/${category === 'anime' ? 'anime' : 'manga'}/${ref.id}`
    case 'mal':
      return `https://myanimelist.net/${category === 'anime' ? 'anime' : 'manga'}/${ref.id}`
    case 'mangaupdates':
      // The site uses the base-36 form of the numeric API id (checked against the API's `url` field).
      return /^\d+$/.test(ref.id) ? `https://www.mangaupdates.com/series/${BigInt(ref.id).toString(36)}` : null
    case 'ranobedb':
      return `https://ranobedb.org/series/${ref.id}`
    case 'kitsu':
      return `https://kitsu.app/${category === 'anime' ? 'anime' : 'manga'}/${ref.id}`
    case 'custom':
      return null
  }
}
