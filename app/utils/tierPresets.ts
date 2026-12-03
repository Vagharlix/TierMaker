import type { Category, ItemSize, TierListSettings } from '#shared/types/tierlist'

export interface TierPreset {
  label: string
  color: string
}

/** The classic tier colours, top to bottom. */
export const DEFAULT_TIERS: readonly TierPreset[] = [
  { label: 'S', color: '#ff7f7f' },
  { label: 'A', color: '#ffbf7f' },
  { label: 'B', color: '#ffdf7f' },
  { label: 'C', color: '#ffff7f' },
  { label: 'D', color: '#bfff7f' },
  { label: 'F', color: '#7fbfff' },
]

/** Colours offered in the tier editor, in addition to a free colour input. */
export const TIER_PALETTE: readonly string[] = [
  '#ff7f7f', '#ffbf7f', '#ffdf7f', '#ffff7f', '#bfff7f', '#7fff7f',
  '#7fffff', '#7fbfff', '#7f7fff', '#ff7fff', '#bf7fbf', '#cfcfcf',
]

/** Cover size in CSS pixels; covers are roughly 2:3. Also used by the PNG export. */
export const ITEM_SIZES: Record<ItemSize, { width: number, height: number }> = {
  small: { width: 60, height: 85 },
  medium: { width: 80, height: 114 },
  large: { width: 104, height: 148 },
}

export const DEFAULT_SETTINGS: TierListSettings = {
  titleLanguage: 'english',
  showTitles: false,
  itemSize: 'medium',
}

export const CATEGORY_LABELS: Record<Category, string> = {
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa / Manhua / Webtoon',
  novel: 'Light novel / Web novel',
}

/** Next colour for a newly added tier: continue the palette after the last tier's colour. */
export function nextTierColor(lastColor: string | undefined): string {
  const index = lastColor ? TIER_PALETTE.indexOf(lastColor.toLowerCase()) : -1
  return TIER_PALETTE[(index + 1) % TIER_PALETTE.length]!
}

/** Black or white, whichever reads better on the given #RRGGBB background. */
export function readableTextColor(background: string): '#000000' | '#ffffff' {
  const match = /^#?([0-9a-f]{6})$/i.exec(background)
  if (!match) return '#000000'
  const value = Number.parseInt(match[1]!, 16)
  const channel = (shift: number) => {
    const c = ((value >> shift) & 0xff) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
  // Contrast against black vs against white.
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff'
}
