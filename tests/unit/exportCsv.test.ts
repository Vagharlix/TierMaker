import { describe, expect, it } from 'vitest'
import { csvCell, listToCsv } from '../../app/utils/exportCsv'
import { addMedia, createTierList, moveItem } from '../../app/utils/tierlistOps'
import { media } from './fixtures'

describe('csvCell', () => {
  it('quotes when needed and neutralises formulas', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('a, "b"')).toBe('"a, ""b"""')
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
    expect(csvCell(undefined)).toBe('')
    expect(csvCell(12)).toBe('12')
  })
})

describe('listToCsv', () => {
  it('lists tiers top to bottom, then Unranked', () => {
    const list = createTierList('novel')
    const first = addMedia(list, media('1', { crossRefs: [{ provider: 'mal', id: '77' }], year: 2014 }))
    addMedia(list, media('2'))
    if (first.status !== 'added') throw new Error('not added')
    moveItem(list, first.item.id, list.tiers[1]!.id)
    const csv = listToCsv(list)
    expect(csv.startsWith('﻿Tier,Rank,Title')).toBe(true)
    const rows = csv.trim().split('\r\n')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toBe('A,1,Work 1,Work 1,Sakuhin 1,作品1,,2014,AniList,1,https://anilist.co/manga/1,1,77,')
    expect(rows[2]!.startsWith('Unranked,,Work 2,')).toBe(true)
  })
})
