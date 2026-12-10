import { describe, expect, it } from 'vitest'
import { parseTierList } from '../../shared/schemas/tierlist'
import { coverSrc, isCanvasSafe, isDataCover, MAX_DATA_COVER_LENGTH } from '../../shared/utils/images'
import { fitWithin, manualWork } from '../../app/utils/manualWork'
import { createTierList } from '../../app/utils/tierlistOps'

const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2Q=='

describe('fitWithin', () => {
  it('shrinks to fit, keeping the shape', () => {
    expect(fitWithin(1000, 1500)).toEqual({ width: 217, height: 325 })
    expect(fitWithin(2000, 500)).toEqual({ width: 230, height: 58 })
  })

  it('never enlarges, and refuses empty images', () => {
    expect(fitWithin(100, 140)).toEqual({ width: 100, height: 140 })
    expect(fitWithin(0, 140)).toEqual({ width: 0, height: 0 })
  })
})

describe('manualWork', () => {
  it('makes a work of its own source, with a tidy title and a sane year', () => {
    const media = manualWork({ title: '  My   web novel ', year: 2021, coverUrl: JPEG }, 'novel')!
    expect(media.ref.provider).toBe('custom')
    expect(media.ref.id).not.toBe('')
    expect(media.title).toEqual({ fallback: 'My web novel' })
    expect(media.year).toBe(2021)
    expect(media.coverUrl).toBe(JPEG)
    expect(manualWork({ title: 'X', year: 99 }, 'novel')!.year).toBeUndefined()
  })

  it('refuses an empty title and covers that are not small images', () => {
    expect(manualWork({ title: '   ' }, 'anime')).toBeNull()
    expect(manualWork({ title: 'X', coverUrl: 'https://example.com/a.jpg' }, 'anime')!.coverUrl).toBe('')
    expect(manualWork({ title: 'X', coverUrl: 'data:text/html;base64,PGI+' }, 'anime')!.coverUrl).toBe('')
  })
})

describe('covers added by hand', () => {
  it('are drawn as they are, without the proxy, and do not taint the export', () => {
    expect(isDataCover(JPEG)).toBe(true)
    expect(coverSrc(JPEG)).toBe(JPEG)
    expect(isCanvasSafe(JPEG)).toBe(true)
    expect(isDataCover(`data:image/png;base64,${'A'.repeat(MAX_DATA_COVER_LENGTH)}`)).toBe(false)
    expect(isDataCover('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false)
  })

  it('survive a saved or imported list', () => {
    const list = createTierList('novel')
    list.items.a = { id: 'a', media: manualWork({ title: 'Mine', coverUrl: JPEG }, 'novel')! }
    list.unrankedItemIds.push('a')
    const parsed = parseTierList(JSON.parse(JSON.stringify(list)))
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.list.items.a!.media.coverUrl).toBe(JPEG)
    expect(parsed.list.items.a!.media.ref.provider).toBe('custom')
  })
})
