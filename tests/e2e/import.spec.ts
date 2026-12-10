import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { itemIds, routeCovers, tier, toastTitle, unranked, waitForSave } from './helpers'

function anime(id: number, title: string, extra: Record<string, unknown> = {}) {
  return {
    id, idMal: id + 1000, type: 'ANIME', format: 'TV', status: 'FINISHED', countryOfOrigin: 'JP', isAdult: false,
    startDate: { year: 2010 }, title: { romaji: title, english: title, native: null }, synonyms: [],
    coverImage: { large: `https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/${id}.jpg`, color: null },
    ...extra,
  }
}

/** AniList as seen by the import: a user's list, and works looked up by MyAnimeList id. */
async function routeAniList(page: Page) {
  await page.route('https://graphql.anilist.co/**', async (route) => {
    const { query, variables } = route.request().postDataJSON() as { query: string, variables: Record<string, unknown> }
    const headers = { 'Access-Control-Allow-Origin': '*' }
    if (query.includes('MediaListCollection')) {
      if (variables.userName !== 'tester') {
        await route.fulfill({ status: 404, headers, json: { errors: [{ message: 'User not found', status: 404 }], data: { MediaListCollection: null } } })
        return
      }
      const entries = [
        { status: 'COMPLETED', score: 95, media: anime(1, 'Best Show') },
        { status: 'COMPLETED', score: 40, media: anime(2, 'Weak Show') },
        { status: 'CURRENT', score: 0, media: anime(3, 'Ongoing Show') },
        { status: 'PLANNING', score: 0, media: anime(4, 'Someday Show') },
        { status: 'COMPLETED', score: 70, media: anime(5, 'Music Video', { format: 'MUSIC' }) },
      ]
      await route.fulfill({ headers, json: { data: { MediaListCollection: { hasNextChunk: false, lists: [{ entries }, { entries: entries.slice(0, 1) }] } } } })
      return
    }
    if (query.includes('idMal_in')) {
      const ids = variables.ids as number[]
      const media = ids.filter(id => id !== 998 && id !== 999).map(id => anime(id - 1000, `MAL work ${id}`))
      await route.fulfill({ headers, json: { data: { Page: { media } } } })
      return
    }
    await route.fulfill({ headers, json: { data: {} } })
  })
}

async function newAnimeList(page: Page) {
  await page.goto('/lists')
  await page.getByRole('button', { name: 'New tierlist' }).first().click()
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page).toHaveURL(/\/lists\/[\w-]+$/)
}

test.beforeEach(async ({ page }) => {
  await routeCovers(page)
  await routeAniList(page)
})

test('imports a public AniList list into Unranked, then by score', async ({ page }) => {
  await newAnimeList(page)
  await page.getByRole('button', { name: 'Import list' }).click()
  const dialog = page.getByRole('dialog')

  await dialog.getByLabel('AniList username').fill('nobody')
  await dialog.getByRole('button', { name: 'Read the list' }).click()
  await expect(dialog.getByText('No AniList user is called “nobody”.')).toBeVisible()

  await dialog.getByLabel('AniList username').fill('tester')
  await dialog.getByRole('button', { name: 'Read the list' }).click()
  const review = dialog.getByTestId('import-review')
  await expect(review).toContainText('Found 5 works in tester’s AniList list.')
  // Named rather than dropped silently, with a link to the work.
  await expect(review).toContainText('1 is a music video, which tierlists leave out: Music Video')
  await expect(review.getByRole('link', { name: 'Music Video' })).toHaveAttribute('href', 'https://anilist.co/anime/5')
  // Planning is left out by default.
  await expect(review.getByRole('checkbox', { name: 'Plan to watch (1)' })).not.toBeChecked()
  await dialog.getByRole('button', { name: 'Add 3 works' }).click()

  await expect(toastTitle(page, '3 works imported')).toBeVisible()
  await expect(page.locator('#unranked-heading')).toContainText('(3)')

  // Again, placing by score: the works already there are skipped.
  await page.getByRole('button', { name: 'Import list' }).click()
  await dialog.getByLabel('AniList username').fill('tester')
  await dialog.getByRole('button', { name: 'Read the list' }).click()
  await expect(review).toContainText('3 already in this tierlist are skipped.')
  await review.getByRole('checkbox', { name: 'Plan to watch (1)' }).check()
  await review.getByText('In tiers, by score').click()
  await expect(review.getByText('1 without a score go to Unranked.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add 1 work' }).click()
  await expect(page.locator('#unranked-heading')).toContainText('(4)')
  await waitForSave(page)
})

test('imports a MyAnimeList export by score through AniList', async ({ page }) => {
  await newAnimeList(page)
  await page.getByRole('button', { name: 'Import list' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'MyAnimeList' }).click()
  const xml = `<?xml version="1.0" encoding="UTF-8" ?><myanimelist><myinfo><user_export_type>1</user_export_type></myinfo>
    <anime><series_animedb_id>1010</series_animedb_id><series_title><![CDATA[Ten]]></series_title><my_score>10</my_score><my_status>Completed</my_status></anime>
    <anime><series_animedb_id>1011</series_animedb_id><series_title><![CDATA[Five]]></series_title><my_score>5</my_score><my_status>Dropped</my_status></anime>
    <anime><series_animedb_id>998</series_animedb_id><series_title><![CDATA[Only on Kitsu]]></series_title><my_score>0</my_score><my_status>Completed</my_status></anime>
    <anime><series_animedb_id>999</series_animedb_id><series_title><![CDATA[Unknown anywhere]]></series_title><my_score>8</my_score><my_status>Completed</my_status></anime>
  </myanimelist>`
  // Kitsu maps MAL ids to its own works: it knows 998.
  await page.route('https://kitsu.app/api/edge/mappings?**', route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: {
      data: [{ id: '1', type: 'mappings', attributes: { externalSite: 'myanimelist/anime', externalId: '998' }, relationships: { item: { data: { id: '42', type: 'anime' } } } }],
      included: [{ id: '42', type: 'anime', attributes: { canonicalTitle: 'Only on Kitsu', subtype: 'special', startDate: '2014-10-04', posterImage: { small: 'https://media.kitsu.app/anime/42/small.jpg' } } }],
    },
  }))
  await dialog.getByTestId('mal-file').setInputFiles({ name: 'animelist.xml', mimeType: 'text/xml', buffer: Buffer.from(xml) })
  await dialog.getByRole('button', { name: 'Read the list' }).click()

  const review = dialog.getByTestId('import-review')
  await expect(review).toContainText('Found 3 works in your MyAnimeList export.')
  await expect(review).toContainText('1 could not be found on AniList or Kitsu: Unknown anywhere')
  await expect(review.getByRole('link', { name: 'Unknown anywhere' })).toHaveAttribute('href', 'https://myanimelist.net/anime/999')
  await review.getByText('In tiers, by score').click()
  await expect(review.getByRole('row', { name: 'S 10 1', exact: true })).toBeVisible()
  await expect(review.getByRole('row', { name: 'A 9 0', exact: true })).toBeVisible()
  await expect(review.getByText('1 without a score go to Unranked.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add 3 works' }).click()

  // 10 → S and 5 → F: the score range 5-10 is split between the six tiers.
  await expect.poll(async () => (await itemIds(tier(page, 0))).length).toBe(1)
  await expect.poll(async () => (await itemIds(tier(page, 5))).length).toBe(1)
  // The work found on Kitsu has no score: it waits in Unranked.
  await expect(unranked(page).getByRole('button', { name: 'Only on Kitsu' })).toBeVisible()
})

test('exports the list as a spreadsheet', async ({ page }) => {
  await newAnimeList(page)
  await page.getByRole('button', { name: 'Import list' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('AniList username').fill('tester')
  await dialog.getByRole('button', { name: 'Read the list' }).click()
  await dialog.getByRole('button', { name: 'Add 3 works' }).click()

  await page.getByRole('button', { name: 'More export formats' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Spreadsheet (.csv)' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('my-anime-tierlist.csv')
  const csv = await readFile(await download.path(), 'utf8')
  expect(csv.split('\r\n')[1]).toMatch(/^Unranked,,Best Show,/)
})
