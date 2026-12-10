import { describe, expect, it } from 'vitest'
import type { TierList } from '../../shared/types/tierlist'
import {
  addMedia, addTier, createTierList, displayTitle, findDuplicateItem, locateItem, moveItem,
  moveItemHorizontally, moveItemVertically, moveTier, removeItem, removeTier, reorderTiers,
} from '../../app/utils/tierlistOps'
import { media } from './fixtures'

function listWith(count: number): { list: TierList, ids: string[] } {
  const list = createTierList('novel', 'Test', new Date('2026-12-03T00:00:00Z'))
  const ids = Array.from({ length: count }, (_, i) => {
    const result = addMedia(list, media(String(i + 1)))
    if (result.status !== 'added') throw new Error('fixture')
    return result.item.id
  })
  return { list, ids }
}

describe('createTierList', () => {
  it('starts with the six classic tiers and an empty reserve', () => {
    const list = createTierList('anime', 'Mine', new Date('2026-12-03T00:00:00Z'))
    expect(list.tiers.map(t => t.label)).toEqual(['S', 'A', 'B', 'C', 'D', 'F'])
    expect(list.category).toBe('anime')
    expect(list.unrankedItemIds).toEqual([])
    expect(list.createdAt).toBe('2026-12-03T00:00:00.000Z')
    expect(new Set(list.tiers.map(t => t.id)).size).toBe(6)
  })
})

describe('addMedia', () => {
  it('adds new works to the end of the reserve', () => {
    const { list, ids } = listWith(3)
    expect(list.unrankedItemIds).toEqual(ids)
    expect(Object.keys(list.items)).toHaveLength(3)
  })

  it('refuses a work of another category (one category per list)', () => {
    const { list } = listWith(0)
    expect(addMedia(list, media('9', { category: 'anime' })).status).toBe('wrong-category')
    expect(list.unrankedItemIds).toEqual([])
  })

  it('finds the same work through a cross reference and does not add it twice', () => {
    const { list } = listWith(0)
    const anilist = media('94970', { crossRefs: [{ provider: 'mal', id: '89357' }] })
    const first = addMedia(list, anilist)
    const fromMal = media('89357', { ref: { provider: 'mal', id: '89357' } })
    const second = addMedia(list, fromMal)
    expect(second.status).toBe('duplicate')
    expect(second.status === 'duplicate' && first.status === 'added' && second.item.id === first.item.id).toBe(true)
    expect(list.unrankedItemIds).toHaveLength(1)
  })

  it('does not confuse the same id on two providers', () => {
    const { list } = listWith(0)
    addMedia(list, media('100'))
    const other = media('100', { ref: { provider: 'ranobedb', id: '100' }, title: { fallback: 'Another work' } })
    expect(findDuplicateItem(list, other)).toBeUndefined()
  })

  it('recognises the same work from another source by its title', () => {
    const { list } = listWith(0)
    addMedia(list, media('100', { year: 2015 }))
    const sameTitle = media('7', { ref: { provider: 'mangaupdates', id: '7' }, title: { fallback: 'WORK 100 (Novel)' }, year: 2014 })
    expect(addMedia(list, sameTitle).status).toBe('duplicate')
  })
})

describe('moving items', () => {
  it('moves an item to a tier, appending by default', () => {
    const { list, ids } = listWith(3)
    const s = list.tiers[0]!.id
    moveItem(list, ids[0]!, s)
    moveItem(list, ids[2]!, s)
    expect(list.tiers[0]!.itemIds).toEqual([ids[0], ids[2]])
    expect(list.unrankedItemIds).toEqual([ids[1]])
  })

  it('treats index as the final position and clamps it', () => {
    const { list, ids } = listWith(4)
    moveItem(list, ids[3]!, null, 0)
    expect(list.unrankedItemIds).toEqual([ids[3], ids[0], ids[1], ids[2]])
    moveItem(list, ids[3]!, null, 99)
    expect(list.unrankedItemIds).toEqual([ids[0], ids[1], ids[2], ids[3]])
  })

  it('returns false for unknown items or containers', () => {
    const { list, ids } = listWith(1)
    expect(moveItem(list, 'nope', null)).toBe(false)
    expect(moveItem(list, ids[0]!, 'no-such-tier')).toBe(false)
    expect(list.unrankedItemIds).toEqual(ids)
  })

  it('moves vertically through tiers then the reserve, keeping the index when possible', () => {
    const { list, ids } = listWith(3)
    const [s, a] = list.tiers
    moveItem(list, ids[0]!, a!.id)
    moveItem(list, ids[1]!, a!.id)
    moveItemVertically(list, ids[1]!, -1)
    expect(locateItem(list, ids[1]!)).toEqual({ container: s!.id, index: 0 })
    expect(moveItemVertically(list, ids[1]!, -1)).toBe(false)
    const last = list.tiers.at(-1)!
    moveItem(list, ids[2]!, last.id)
    moveItemVertically(list, ids[2]!, 1)
    expect(locateItem(list, ids[2]!)?.container).toBeNull()
    expect(moveItemVertically(list, ids[2]!, 1)).toBe(false)
  })

  it('swaps with neighbours horizontally and stops at the edges', () => {
    const { list, ids } = listWith(3)
    expect(moveItemHorizontally(list, ids[0]!, -1)).toBe(false)
    moveItemHorizontally(list, ids[0]!, 1)
    expect(list.unrankedItemIds).toEqual([ids[1], ids[0], ids[2]])
    expect(moveItemHorizontally(list, ids[2]!, 1)).toBe(false)
  })

  it('removes an item from its container and from the item map', () => {
    const { list, ids } = listWith(2)
    moveItem(list, ids[0]!, list.tiers[1]!.id)
    expect(removeItem(list, ids[0]!)).toBe(true)
    expect(list.tiers[1]!.itemIds).toEqual([])
    expect(list.items[ids[0]!]).toBeUndefined()
    expect(removeItem(list, ids[0]!)).toBe(false)
  })
})

describe('tiers', () => {
  it('adds a tier at an index with the next palette colour', () => {
    const { list } = listWith(0)
    const tier = addTier(list, { label: 'Top' }, 0)
    expect(list.tiers[0]).toBe(tier)
    expect(tier.color).toMatch(/^#[0-9a-f]{6}$/)
    expect(addTier(list).label).toBe('New')
    expect(list.tiers).toHaveLength(8)
  })

  it('sends the items of a removed tier back to the reserve, in order', () => {
    const { list, ids } = listWith(3)
    const b = list.tiers[2]!
    moveItem(list, ids[1]!, b.id)
    moveItem(list, ids[0]!, b.id)
    removeTier(list, b.id)
    expect(list.tiers.map(t => t.label)).toEqual(['S', 'A', 'C', 'D', 'F'])
    expect(list.unrankedItemIds).toEqual([ids[2], ids[1], ids[0]])
  })

  it('reorders tiers and refuses to move past the ends', () => {
    const { list } = listWith(0)
    const s = list.tiers[0]!.id
    expect(moveTier(list, s, -1)).toBe(false)
    moveTier(list, s, 1)
    expect(list.tiers.map(t => t.label).slice(0, 2)).toEqual(['A', 'S'])
  })

  it('puts the tiers in a dragged order without losing any', () => {
    const { list, ids } = listWith(1)
    moveItem(list, ids[0]!, list.tiers[1]!.id)
    const [s, a, b] = list.tiers.map(t => t.id)
    reorderTiers(list, [b!, s!, 'unknown', b!, a!])
    expect(list.tiers.map(t => t.label)).toEqual(['B', 'S', 'A', 'C', 'D', 'F'])
    expect(list.tiers[2]!.itemIds).toEqual([ids[0]])
  })
})

describe('displayTitle', () => {
  const m = media('1', { title: { romaji: 'Ookami to Koushinryou', english: 'Spice & Wolf', native: '狼と香辛料', fallback: 'Spice & Wolf' } })

  it('uses the requested language', () => {
    expect(displayTitle(m, 'english')).toBe('Spice & Wolf')
    expect(displayTitle(m, 'romaji')).toBe('Ookami to Koushinryou')
    expect(displayTitle(m, 'native')).toBe('狼と香辛料')
  })

  it('falls back when a title is missing', () => {
    const noEnglish = media('2', { title: { romaji: 'Honzuki', fallback: 'Bookworm' } })
    expect(displayTitle(noEnglish, 'english')).toBe('Honzuki')
    expect(displayTitle(media('3', { title: { fallback: 'Only' } }), 'native')).toBe('Only')
  })
})
