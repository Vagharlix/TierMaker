import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { itemIds, openSample, routeCovers, tier, toastTitle, unranked, waitForSave } from './helpers'

test.beforeEach(async ({ page }) => {
  await routeCovers(page)
})

test('keeps changes after a reload', async ({ page }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  await page.locator(`[data-item-id="${a}"]`).focus()
  await page.keyboard.press('1')
  await page.getByRole('textbox', { name: 'Tierlist title' }).fill('My light novels')
  await waitForSave(page)

  await page.reload()
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await expect(page.getByRole('textbox', { name: 'Tierlist title' })).toHaveValue('My light novels')
  await expect(page).toHaveTitle('My light novels · TierMaker')
})

test('creates, renames, duplicates and deletes lists from the library', async ({ page }) => {
  await page.goto('/lists')
  await page.getByRole('button', { name: 'New tierlist' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'New tierlist' })
  await dialog.getByText('Manhwa / Manhua / Webtoon').click()
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Webtoons')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page).toHaveURL(/\/lists\/[\w-]+$/)
  await expect(page.getByText('Manhwa / Manhua / Webtoon', { exact: true })).toBeVisible()
  await expect(page.locator('[data-tier-id]')).toHaveCount(6)

  await page.getByRole('link', { name: 'My tierlists' }).click()
  const card = page.locator('[data-list-id]')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('Webtoons')

  await page.getByRole('button', { name: 'Actions for Webtoons' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('dialog').getByRole('textbox', { name: 'Title' }).fill('Best webtoons')
  await page.getByRole('button', { name: 'Rename' }).click()
  await expect(card).toContainText('Best webtoons')

  await page.getByRole('button', { name: 'Actions for Best webtoons' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await expect(page.locator('[data-list-id]')).toHaveCount(2)
  await expect(page.getByText('Best webtoons (copy)')).toBeVisible()

  await page.getByRole('button', { name: 'Actions for Best webtoons (copy)' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('[data-list-id]')).toHaveCount(1)
})

test('shares a list as a file that a friend imports', async ({ page, browser, baseURL }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  await page.locator(`[data-item-id="${a}"]`).focus()
  await page.keyboard.press('2')
  await waitForSave(page)

  await page.getByRole('button', { name: 'Share' }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: /Tierlist file \(\.json\)/ }).click(),
  ])
  expect(download.suggestedFilename()).toBe('light-novels-sample.json')
  const json = JSON.parse(await readFile((await download.path())!, 'utf8'))
  expect(json).toMatchObject({ schemaVersion: 1, category: 'novel', exportedBy: 'TierMaker' })

  // The friend, in another browser: imports it from My tierlists and opens it from the toast.
  const friend = await browser.newPage({ baseURL })
  await routeCovers(friend)
  await friend.goto('/lists')
  await friend.getByTestId('import-json').setInputFiles((await download.path())!)
  await expect(toastTitle(friend, '“Light novels (sample)” imported')).toBeVisible()
  await friend.getByRole('link', { name: 'Open it' }).click()
  await expect(friend).toHaveURL(/\/lists\/[\w-]+$/)
  await expect.poll(() => itemIds(tier(friend, 1)).then(ids => ids.length)).toBe(1)

  // Dropped on the page, the file is imported too.
  const bytes = [...await readFile((await download.path())!)]
  await friend.goto('/lists')
  await expect(friend.locator('[data-list-id]')).toHaveCount(1)
  const dropped = await friend.evaluateHandle((data) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(data)], 'light-novels-sample.json', { type: 'application/json' }))
    return transfer
  }, bytes)
  await friend.locator('main').dispatchEvent('dragenter', { dataTransfer: dropped })
  await friend.locator('main').dispatchEvent('drop', { dataTransfer: dropped })
  await expect(friend.locator('[data-list-id]')).toHaveCount(2)
  await friend.close()
})

test('refuses a file that is not a tierlist', async ({ page }) => {
  await page.goto('/lists')
  await page.getByTestId('import-json').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":"world"}') })
  await expect(toastTitle(page, 'This file is not a TierMaker list')).toBeVisible()
  await expect(page.locator('[data-list-id]')).toHaveCount(0)
})

test('shows a clear message for an unknown list and redirects the old editor URL', async ({ page }) => {
  await page.goto('/lists/does-not-exist')
  await expect(page.getByText('This tierlist does not exist in this browser')).toBeVisible()
  await page.goto('/editor')
  await expect(page).toHaveURL(/\/lists$/)
})

async function coversFromLibraryToExport(page: Page) {
  // The library card loads the covers first; the editor and the export must not be handed a
  // cached response without CORS headers (see CoverImage.vue).
  await openSample(page)
  await page.getByRole('link', { name: 'My tierlists' }).click()
  await expect(page.locator('[data-list-id] img')).toHaveCount(5)
  await expect.poll(() => page.locator('[data-list-id] img').evaluateAll(imgs => imgs.every(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0))).toBe(true)

  await page.locator('[data-list-id]').getByRole('link').click()
  await page.getByRole('switch', { name: 'Include unranked' }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export image' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('light-novels-sample.png')
  await expect(toastTitle(page, /could not be loaded/)).toHaveCount(0)
  await expect(page.locator('[data-item-id] img')).toHaveCount(12)
  await expect.poll(() => page.locator('[data-item-id] img').evaluateAll(imgs => imgs.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBe(true)
}

test('covers shown in the library can still be drawn in the PNG export', async ({ page }) => {
  await coversFromLibraryToExport(page)
})

test.describe('with the real image CDNs', () => {
  // Network test, off by default: E2E_LIVE=1 (the server needs outbound access for /api/img).
  // Routed responses skip the browser's HTTP cache, so only real CDNs reproduce the AniList
  // CORS caching trap.
  test.skip(!process.env.E2E_LIVE, 'set E2E_LIVE=1 to run against AniList, RanobeDB and MangaUpdates')

  test('covers shown in the library can still be drawn in the PNG export', async ({ page }) => {
    await page.unrouteAll()
    await coversFromLibraryToExport(page)
  })
})
