import { expect, test, type Page } from '@playwright/test'
import { itemIds, openSample, routeCovers, tier, unranked } from './helpers'

test.beforeEach(async ({ page }) => {
  await routeCovers(page)
})

/** Playwright's touchscreen only taps, so drive touch events through the Chrome DevTools Protocol. */
async function touchPath(page: Page, points: { x: number, y: number }[], holdMs: number) {
  const cdp = await page.context().newCDPSession(page)
  const touch = (p: { x: number, y: number }) => [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touch(points[0]!) })
  await page.waitForTimeout(holdMs)
  for (const point of points.slice(1)) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touch(point) })
    await page.waitForTimeout(30)
  }
  await page.waitForTimeout(120)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

function line(from: { x: number, y: number }, to: { x: number, y: number }, steps: number) {
  return Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }))
}

test('press and hold, then drag a cover into a tier', async ({ page }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  const item = page.locator(`[data-item-id="${a}"]`)
  const target = tier(page, 5)
  await item.scrollIntoViewIfNeeded()
  await expect(target).toBeInViewport()
  const from = (await item.boundingBox())!
  const to = (await target.boundingBox())!

  // Hold longer than the 150 ms touch delay before moving.
  await touchPath(page, line({ x: from.x + 20, y: from.y + 20 }, { x: to.x + 40, y: to.y + to.height / 2 }, 15), 300)
  await expect.poll(() => itemIds(tier(page, 5))).toEqual([a])
  await expect(page.locator('[data-item-id]')).toHaveCount(12)
})

test('a quick swipe does not start a drag', async ({ page }) => {
  await openSample(page)
  const before = await itemIds(unranked(page))
  const item = page.locator(`[data-item-id="${before[0]}"]`)
  await item.scrollIntoViewIfNeeded()
  const from = (await item.boundingBox())!

  await touchPath(page, line({ x: from.x + 20, y: from.y + 20 }, { x: from.x + 20, y: from.y - 180 }, 8), 0)
  await page.waitForTimeout(300)
  expect(await itemIds(unranked(page))).toEqual(before)
})
