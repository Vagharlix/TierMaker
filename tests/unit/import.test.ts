import { gzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addMedia, createTierList } from '../../app/utils/tierlistOps'
import { parseMalExport, readMalFile } from '../../app/utils/import/malXml'
import { normalizeStatus, otherCategoriesText, planImport, scoreBands, type ImportEntry } from '../../app/utils/import/plan'
import { resolveMalEntries } from '../../app/utils/import/sources'
import { media } from './fixtures'

const MAL_ANIME = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist>
  <myinfo>
    <user_id>1</user_id>
    <user_name>someone</user_name>
    <user_export_type>1</user_export_type>
    <user_total_anime>3</user_total_anime>
  </myinfo>
  <anime>
    <series_animedb_id>5114</series_animedb_id>
    <series_title><![CDATA[Fullmetal Alchemist: Brotherhood]]></series_title>
    <series_type>TV</series_type>
    <series_episodes>64</series_episodes>
    <my_score>10</my_score>
    <my_status>Completed</my_status>
  </anime>
  <anime>
    <series_animedb_id>1</series_animedb_id>
    <series_title><![CDATA[Cowboy Bebop & Friends]]></series_title>
    <my_score>0</my_score>
    <my_status>Plan to Watch</my_status>
  </anime>
  <anime>
    <series_animedb_id>30</series_animedb_id>
    <series_title>Neon Genesis &amp; Evangelion</series_title>
    <my_score>7</my_score>
    <my_status>3</my_status>
  </anime>
</myanimelist>`

describe('parseMalExport', () => {
  it('reads ids, titles, scores and statuses of an anime export', () => {
    const exported = parseMalExport(MAL_ANIME)
    expect(exported.kind).toBe('anime')
    expect(exported.entries).toEqual([
      { malId: '5114', title: 'Fullmetal Alchemist: Brotherhood', score: 10, status: 'completed' },
      { malId: '1', title: 'Cowboy Bebop & Friends', score: 0, status: 'planning' },
      { malId: '30', title: 'Neon Genesis & Evangelion', score: 7, status: 'paused' },
    ])
  })

  it('reads a manga export', () => {
    const xml = `<myanimelist><myinfo><user_export_type>2</user_export_type></myinfo>
      <manga><manga_mangadb_id>2</manga_mangadb_id><manga_title><![CDATA[Berserk]]></manga_title><my_score>9</my_score><my_status>Reading</my_status></manga></myanimelist>`
    expect(parseMalExport(xml)).toEqual({ kind: 'manga', entries: [{ malId: '2', title: 'Berserk', score: 9, status: 'current' }] })
  })

  it('keeps brackets that end a CDATA title', () => {
    const xml = `<myanimelist><myinfo><user_export_type>1</user_export_type></myinfo>
      <anime><series_animedb_id>52034</series_animedb_id><series_title><![CDATA[[Oshi no Ko]]]></series_title><my_score>6</my_score><my_status>Completed</my_status></anime></myanimelist>`
    expect(parseMalExport(xml).entries[0]!.title).toBe('[Oshi no Ko]')
  })

  it('refuses other files', () => {
    expect(() => parseMalExport('<html></html>')).toThrow(/not a MyAnimeList export/)
  })

  it('opens gzipped exports, as MyAnimeList serves them', async () => {
    const file = new File([gzipSync(MAL_ANIME)], 'animelist.xml.gz')
    expect(parseMalExport(await readMalFile(file)).entries).toHaveLength(3)
    expect(await readMalFile(new File([MAL_ANIME], 'animelist.xml'))).toBe(MAL_ANIME)
  })
})

describe('normalizeStatus', () => {
  it('understands AniList and MyAnimeList statuses', () => {
    expect(normalizeStatus('REPEATING')).toBe('current')
    expect(normalizeStatus('On-Hold')).toBe('paused')
    expect(normalizeStatus('Plan to Read')).toBe('planning')
    expect(normalizeStatus('6')).toBe('planning')
    expect(normalizeStatus('dropped')).toBe('dropped')
    expect(normalizeStatus('???')).toBeNull()
  })
})

describe('scoreBands', () => {
  const list = createTierList('novel')

  it('splits the score range of the user between the tiers', () => {
    // MyAnimeList scores 5 to 10 on six tiers: one score per tier.
    expect(scoreBands(list.tiers, [50, 60, 70, 80, 90, 100]).map(band => [band.label, band.min, band.max])).toEqual([
      ['S', 93, 100], ['A', 84, 92], ['B', 76, 83], ['C', 67, 75], ['D', 59, 66], ['F', 50, 58],
    ])
  })

  it('uses fewer tiers than there are distinct scores', () => {
    expect(scoreBands(list.tiers, [80, 81]).map(band => band.label)).toEqual(['S', 'A'])
    expect(scoreBands(list.tiers, [])).toEqual([])
  })
})

describe('planImport', () => {
  function entry(id: string, score: number | null, status: ImportEntry['status'] = 'completed', overrides = {}): ImportEntry {
    return { media: media(id, overrides), score, status }
  }

  it('puts everything in Unranked by default, best scores first', () => {
    const list = createTierList('novel')
    const plan = planImport(list, [entry('1', 60), entry('2', null), entry('3', 90)], { statuses: ['completed'], placement: 'unranked' })
    expect(plan.additions.map(addition => [addition.media.ref.id, addition.tierId])).toEqual([['3', null], ['1', null], ['2', null]])
    expect(plan.counts.unscored).toBe(1)
  })

  it('places by score when asked, unscored works staying in Unranked', () => {
    const list = createTierList('novel')
    const plan = planImport(list, [entry('1', 100), entry('2', 50), entry('3', null)], { statuses: ['completed'], placement: 'score' })
    const [s, , , , , f] = list.tiers
    expect(plan.additions.map(addition => addition.tierId)).toEqual([s!.id, f!.id, null])
    expect(plan.bands[0]!.count).toBe(1)
  })

  it('skips other categories, unchecked statuses and works already in the list', () => {
    const list = createTierList('novel')
    addMedia(list, media('1'))
    const plan = planImport(list, [
      entry('1', 80),
      entry('2', 80, 'planning'),
      entry('3', 80, 'completed', { category: 'manga' }),
      entry('4', 80, 'dropped'),
      entry('4', 70, 'dropped'),
    ], { statuses: ['completed', 'dropped'], placement: 'unranked' })
    expect(plan.additions.map(addition => addition.media.ref.id)).toEqual(['4'])
    expect(plan.counts).toMatchObject({ total: 5, otherCategory: 1, otherCategories: { manga: 1 }, filteredOut: 1, alreadyInList: 2 })
    expect(plan.counts.byStatus).toMatchObject({ completed: 1, planning: 1, dropped: 2 })
  })

  it('names the other categories, most common first', () => {
    expect(otherCategoriesText({ novel: 1, manhwa: 21 })).toBe('Manhwa / Manhua / Webtoon (21), Light novel / Web novel (1)')
    expect(otherCategoriesText({ manga: 0, anime: 2 })).toBe('Anime (2)')
  })
})

describe('resolveMalEntries', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sets apart the works AniList lacks and those no tierlist holds', async () => {
    const anime = (idMal: number, format: string) => ({
      id: idMal + 1000, idMal, type: 'ANIME', format, countryOfOrigin: 'JP', title: { romaji: `Work ${idMal}` }, coverImage: {},
    })
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: { Page: { media: [anime(1, 'TV'), anime(2, 'MUSIC')] } } })))
    vi.stubGlobal('fetch', fetch)
    const result = await resolveMalEntries('anime', [
      { malId: '1', title: 'Show', score: 8, status: 'completed' },
      { malId: '2', title: 'Clip', score: 7, status: 'completed' },
      { malId: '3', title: 'Prologue', score: 0, status: null },
    ], () => {})
    expect(fetch).toHaveBeenCalledOnce()
    expect(result.entries.map(entry => [entry.media.ref.id, entry.score, entry.status])).toEqual([['1001', 80, 'completed']])
    expect(result.uncovered).toEqual([{ title: 'Clip', reason: 'music', url: 'https://myanimelist.net/anime/2' }])
    expect(result.missing.map(entry => entry.title)).toEqual(['Prologue'])
  })
})
