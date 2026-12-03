import type { MediaSummary } from '../../shared/types/tierlist'

export function media(id: string, overrides: Partial<MediaSummary> = {}): MediaSummary {
  return {
    ref: { provider: 'anilist', id },
    crossRefs: [],
    category: 'novel',
    title: { english: `Work ${id}`, romaji: `Sakuhin ${id}`, native: `作品${id}`, fallback: `Work ${id}` },
    coverUrl: `https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/${id}.jpg`,
    isAdult: false,
    ...overrides,
  }
}
