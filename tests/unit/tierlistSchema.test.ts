import { describe, expect, it } from 'vitest'
import { parseTierList } from '../../shared/schemas/tierlist'
import { addMedia, createTierList, moveItem } from '../../app/utils/tierlistOps'
import { media } from './fixtures'

function validList() {
  const list = createTierList('novel', 'Valid')
  const a = addMedia(list, media('1'))
  const b = addMedia(list, media('2'))
  if (a.status !== 'added' || b.status !== 'added') throw new Error('fixture')
  moveItem(list, a.item.id, list.tiers[0]!.id)
  return { list, a: a.item.id, b: b.item.id }
}

describe('parseTierList', () => {
  it('accepts a list made by the app, unchanged', () => {
    const { list } = validList()
    const result = parseTierList(JSON.parse(JSON.stringify(list)))
    expect(result.ok && result.repaired).toEqual([])
    expect(result.ok && result.list).toEqual(list)
  })

  it('rejects other schema versions and categories with a readable path', () => {
    const { list } = validList()
    expect(parseTierList({ ...list, schemaVersion: 2 })).toMatchObject({ ok: false, error: expect.stringContaining('schemaVersion') })
    expect(parseTierList({ ...list, category: 'games' })).toMatchObject({ ok: false, error: expect.stringContaining('category') })
    expect(parseTierList('nope')).toMatchObject({ ok: false })
  })

  it('rejects bad colours but fixes what it can', () => {
    const { list } = validList()
    const bad = JSON.parse(JSON.stringify(list))
    bad.tiers[0].color = 'red'
    expect(parseTierList(bad).ok).toBe(false)

    const lenient = JSON.parse(JSON.stringify(list))
    lenient.settings = { titleLanguage: 'klingon', showTitles: 'yes', itemSize: 'huge' }
    lenient.tiers[0].label = 'x'.repeat(100)
    const result = parseTierList(lenient)
    expect(result.ok && result.list.settings).toEqual({ titleLanguage: 'english', showTitles: false, itemSize: 'medium' })
    expect(result.ok && result.list.tiers[0]!.label).toHaveLength(40)
  })

  it('drops cover URLs that are not HTTPS', () => {
    const { list, a } = validList()
    const data = JSON.parse(JSON.stringify(list))
    data.items[a].media.coverUrl = 'javascript:alert(1)'
    const result = parseTierList(data)
    expect(result.ok && result.list.items[a]!.media.coverUrl).toBe('')
  })

  it('keeps covers from the known image hosts only', () => {
    const { list, a } = validList()
    const covers = {
      'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1.png': true,
      'https://media.kitsu.app/anime/1/poster_image/small.jpeg': true,
      'https://tracker.example.com/pixel.png': false,
      'https://s4.anilist.co.example.com/a.png': false,
      'https://s4.anilist.co:8443/a.png': false,
    }
    for (const [url, kept] of Object.entries(covers)) {
      const data = JSON.parse(JSON.stringify(list))
      data.items[a].media.coverUrl = url
      const result = parseTierList(data)
      expect(result.ok && result.list.items[a]!.media.coverUrl, url).toBe(kept ? url : '')
    }
  })

  it('repairs placements: unknown ids, duplicates and orphans', () => {
    const { list, a, b } = validList()
    const data = JSON.parse(JSON.stringify(list))
    data.tiers[1].itemIds = ['ghost', a]
    data.unrankedItemIds = []
    const result = parseTierList(data)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.list.tiers[0]!.itemIds).toEqual([a])
    expect(result.list.tiers[1]!.itemIds).toEqual([])
    expect(result.list.unrankedItemIds).toEqual([b])
    expect(result.repaired.length).toBeGreaterThanOrEqual(3)
  })

  it('removes items of another category', () => {
    const { list, b } = validList()
    const data = JSON.parse(JSON.stringify(list))
    data.items[b].media.category = 'anime'
    const result = parseTierList(data)
    expect(result.ok && Object.keys(result.list.items)).toHaveLength(1)
    expect(result.ok && result.list.unrankedItemIds).toEqual([])
  })
})
