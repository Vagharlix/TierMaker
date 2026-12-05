import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 3000)
// E2E_PREVIEW=1 tests the production build (run `pnpm build` first); otherwise the dev server.
const command = process.env.E2E_PREVIEW
  ? 'node .output/server/index.mjs'
  : `pnpm exec nuxt dev --port ${port}`

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'off',
  },
  projects: [
    // Tall enough for the six tiers and the Unranked pool to be on screen together while dragging.
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 1200 } }, testIgnore: /touch\.spec/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /touch\.spec/ },
  ],
  webServer: {
    command,
    url: `http://localhost:${port}/editor`,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
