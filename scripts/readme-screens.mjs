// Screenshots of the README (docs/assets), taken on a running server with real data:
//   pnpm build && node .output/server/index.mjs &
//   node scripts/readme-screens.mjs            # BASE_URL=http://localhost:3000 OUT_DIR=docs/assets
// It needs the network (AniList, RanobeDB, MangaUpdates and their covers). In a cloud session,
// start the server with NODE_USE_ENV_PROXY=1.
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, devices } from '@playwright/test'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000'
const OUT_DIR = process.env.OUT_DIR ?? 'docs/assets'

/** A MyAnimeList export of well-known series with varied scores: no real person's list. */
const MAL_SCORES = [
  [5114, 10], [9253, 10], [52991, 10], [37521, 9], [11061, 9], [1, 9], [19, 9], [16498, 8], [1535, 8], [32281, 8],
  [199, 9], [28851, 8], [33352, 8], [40748, 7], [44511, 7], [50265, 7], [31240, 7], [30276, 6], [21, 8], [38000, 6],
  [20, 5], [31964, 5], [35849, 4], [39535, 7],
]
const MAL_EXPORT = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist><myinfo><user_export_type>1</user_export_type></myinfo>
${MAL_SCORES.map(([id, score]) => `<anime><series_animedb_id>${id}</series_animedb_id><series_title><![CDATA[#${id}]]></series_title><my_score>${score}</my_score><my_status>Completed</my_status></anime>`).join('\n')}
</myanimelist>`

async function settle(page, ms = 1500) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(ms)
}

async function newList(page, category, title) {
  await page.goto(`${BASE_URL}/lists`)
  await page.getByRole('button', { name: 'New tierlist' }).first().click()
  await page.getByText(category, { exact: true }).click()
  await page.getByRole('dialog').getByRole('textbox', { name: 'Title' }).fill(title)
  await page.getByRole('button', { name: 'Create' }).click()
  await page.waitForURL(/\/lists\/[\w-]+$/)
}

async function importMal(page, { screenshot } = {}) {
  await page.getByRole('button', { name: 'Import list' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'MyAnimeList' }).click()
  await dialog.getByTestId('mal-file').setInputFiles({ name: 'animelist.xml', mimeType: 'text/xml', buffer: Buffer.from(MAL_EXPORT) })
  await dialog.getByRole('button', { name: 'Read the list' }).click()
  await dialog.getByTestId('import-review').waitFor({ timeout: 60_000 })
  await dialog.getByText('In tiers, by score').click()
  if (screenshot) await screenshot(dialog)
  await dialog.getByRole('button', { name: /^Add \d+ works$/ }).click()
  // Let the "works imported" notification go away before the next screenshot.
  await page.locator('[data-slot="title"]').filter({ hasText: 'imported' }).waitFor({ state: 'hidden', timeout: 15_000 })
  await settle(page)
}

async function shot(target, name) {
  await target.screenshot({ path: join(OUT_DIR, name), type: 'jpeg', quality: 80 })
  console.log('saved', name)
}

await mkdir(OUT_DIR, { recursive: true })
const browser = await chromium.launch()

// Desktop
const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5, colorScheme: 'light' })
const page = await desktop.newPage()

await newList(page, 'Anime', 'Anime I have finished')
await importMal(page, { screenshot: dialog => shot(dialog, 'import.jpg') })
await page.locator('[data-tier-id]').first().locator('[data-item-id]').first().click()
await settle(page)
await page.evaluate(() => window.scrollTo(0, 0))
await shot(page, 'hero.jpg')

// Export the image, then show it at a readable size.
const download = page.waitForEvent('download')
await page.getByRole('button', { name: 'Export PNG' }).click()
const png = await readFile(await (await download).path())
const viewer = await desktop.newPage()
await viewer.setContent(`<body style="margin:0;background:#fff"><img id="png" style="width:1000px;display:block" src="data:image/png;base64,${png.toString('base64')}"></body>`)
await viewer.waitForTimeout(500)
await shot(viewer.locator('#png'), 'export.jpg')
await viewer.close()

await newList(page, 'Light novel / Web novel', 'Light novels')
await page.getByRole('searchbox').fill('apothecary diaries')
await page.getByTestId('search-results').waitFor({ timeout: 30_000 })
await settle(page, 2500)
await page.locator('[data-result]').first().click()
await settle(page)
await page.setViewportSize({ width: 1280, height: 700 })
await shot(page, 'search.jpg')
await page.setViewportSize({ width: 1280, height: 900 })
await page.getByRole('group', { name: 'Add to' }).getByRole('button', { name: 'S', exact: true }).click()
for (const [terms, tier] of [['mushoku tensei', 'A'], ['spice and wolf', 'A'], ['overlord', 'B']]) {
  await page.getByRole('searchbox').fill(terms)
  await page.locator('[data-result]').first().waitFor({ timeout: 30_000 })
  await settle(page, 2000)
  await page.locator('[data-result]').first().click()
  await page.getByRole('group', { name: 'Add to' }).getByRole('button', { name: tier, exact: true }).click()
}
await settle(page)

await page.goto(`${BASE_URL}/lists`)
await settle(page)
await page.setViewportSize({ width: 1280, height: 420 })
await shot(page, 'library.jpg')
await desktop.close()

// Phone, dark theme
const phone = await browser.newContext({ ...devices['Pixel 7'], colorScheme: 'dark' })
const mobile = await phone.newPage()
await newList(mobile, 'Anime', 'Anime I have finished')
await importMal(mobile)
await mobile.evaluate(() => window.scrollTo(0, 0))
await shot(mobile, 'phone-editor.jpg')
await mobile.getByRole('searchbox').fill('frieren')
await mobile.getByTestId('search-results').waitFor({ timeout: 30_000 })
await settle(mobile, 2500)
await mobile.locator('[data-result]').first().tap()
await settle(mobile)
await mobile.getByTestId('preview').scrollIntoViewIfNeeded()
await mobile.evaluate(() => window.scrollBy(0, -140))
await shot(mobile, 'phone-search.jpg')
await phone.close()

await browser.close()

