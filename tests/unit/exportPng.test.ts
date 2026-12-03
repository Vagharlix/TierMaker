import { describe, expect, it } from 'vitest'
import { computeExportLayout, fileNameFor, wrapText } from '../../app/utils/exportPng'
import { addMedia, createTierList, moveItem } from '../../app/utils/tierlistOps'
import { media } from './fixtures'

/** Every character is 10 px wide. */
const measure = (text: string) => text.length * 10

describe('wrapText', () => {
  it('keeps short text on one line', () => {
    expect(wrapText(measure, 'Overlord', 100, 3)).toEqual(['Overlord'])
  })

  it('wraps on spaces', () => {
    expect(wrapText(measure, 'Spice and Wolf', 90, 3)).toEqual(['Spice and', 'Wolf'])
  })

  it('breaks words without spaces, such as Japanese titles', () => {
    expect(wrapText(measure, '転生したらスライムだった件', 50, 5)).toEqual(['転生したら', 'スライムだ', 'った件'])
  })

  it('adds an ellipsis when lines run out', () => {
    const lines = wrapText(measure, 'one two three four five', 50, 2)
    expect(lines).toHaveLength(2)
    expect(lines[1]!.endsWith('…')).toBe(true)
    expect(measure(lines[1]!)).toBeLessThanOrEqual(50)
  })
})

describe('computeExportLayout', () => {
  function sampleList(ranked: number, unranked: number) {
    const list = createTierList('novel', 'Layout')
    for (let i = 0; i < ranked + unranked; i++) {
      const result = addMedia(list, media(String(i), i % 2 ? { ref: { provider: 'ranobedb', id: String(i) } } : {}))
      if (result.status === 'added' && i < ranked) moveItem(list, result.item.id, list.tiers[0]!.id)
    }
    return list
  }

  it('fits the width to the longest tier, between 5 and 10 covers', () => {
    expect(computeExportLayout(sampleList(2, 0)).itemsPerRow).toBe(5)
    expect(computeExportLayout(sampleList(7, 0)).itemsPerRow).toBe(7)
    expect(computeExportLayout(sampleList(25, 0)).itemsPerRow).toBe(10)
  })

  it('wraps a long tier over several lines and stacks rows', () => {
    const layout = computeExportLayout(sampleList(25, 0))
    const [s, a] = layout.rows
    expect(s!.height).toBe(3 * layout.itemHeight)
    expect(a!.y).toBe(s!.y + s!.height + 1)
    expect(layout.rows).toHaveLength(6)
  })

  it('adds the unranked row only when asked and not empty', () => {
    const list = sampleList(1, 2)
    expect(computeExportLayout(list).rows).toHaveLength(6)
    const withReserve = computeExportLayout(list, { includeUnranked: true })
    expect(withReserve.rows.at(-1)!.label).toBe('Unranked')
    expect(computeExportLayout(sampleList(1, 0), { includeUnranked: true }).rows).toHaveLength(6)
  })

  it('credits only the providers whose covers are in the image', () => {
    expect(computeExportLayout(sampleList(1, 2)).credits).toBe('Data and covers: AniList')
    expect(computeExportLayout(sampleList(1, 2), { includeUnranked: true }).credits).toBe('Data and covers: AniList, RanobeDB')
    expect(computeExportLayout(sampleList(0, 0)).credits).toBe('')
  })
})

describe('fileNameFor', () => {
  it('slugifies the title', () => {
    expect(fileNameFor('Light novels (sample)', 'png')).toBe('light-novels-sample.png')
    expect(fileNameFor('Café — 2026!', 'json')).toBe('cafe-2026.json')
    expect(fileNameFor('狼と香辛料', 'png')).toBe('tierlist.png')
  })
})
