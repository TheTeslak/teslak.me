import type { TestOptions } from './tests/e2e/fixtures.ts'
import { existsSync } from 'node:fs'
import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

// The sandbox and CI images ship a system Chromium; Playwright's own browser
// download is the fallback (`pnpm exec playwright install chromium`).
const executablePath =
  process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

const port = Number(process.env.E2E_PORT || 4322)
const baseURL = process.env.BASE_URL || `http://127.0.0.1:${port}`
// The fixtures server: a `TEST_FIXTURES=1` build into .work/dist-fixtures
// (src/integrations/test-fixtures.ts), for what no published page provides.
const fixturesPort = port + 1
const fixturesURL = `http://127.0.0.1:${fixturesPort}`

const shared = {
  baseURL,
  fixturesURL,
  colorScheme: 'light' as const,
  reducedMotion: 'reduce' as const,
  launchOptions: { executablePath, args: ['--no-sandbox'] },
  trace: 'retain-on-first-failure' as const,
  screenshot: 'only-on-failure' as const,
}

export default defineConfig<TestOptions>({
  testDir: 'tests/e2e',
  outputDir: '.work/e2e-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never', outputFolder: '.work/e2e-report' }]]
    : 'list',
  // Untagged tests run in both projects; `@phone` and `@desktop` ones only in
  // the project where they mean something.
  projects: [
    {
      name: 'phone',
      grepInvert: /@desktop/,
      use: {
        ...shared,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: false,
      },
    },
    {
      name: 'desktop',
      grepInvert: /@phone/,
      use: {
        ...devices['Desktop Chrome'],
        ...shared,
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
      },
    },
  ],
  webServer: [
    // `--ignore-lock` on both servers: `astro preview` keeps one lock file per
    // project and refuses to start a second server, and this suite runs two.
    // `pnpm build` first: the suite tests what will be deployed.
    ...(process.env.BASE_URL
      ? []
      : [
          {
            command: `pnpm exec astro preview --ignore-lock --host 127.0.0.1 --port ${port}`,
            url: baseURL,
            reuseExistingServer: !process.env.CI,
            timeout: 60_000,
          },
        ]),
    // Rebuilt on every run, in a few seconds: `astro build` alone, without
    // the search index or checks of `pnpm build`.
    {
      command: `pnpm exec astro build && pnpm exec astro preview --ignore-lock --host 127.0.0.1 --port ${fixturesPort}`,
      env: { TEST_FIXTURES: '1', CONTENT_ROOTS: 'src/content,tests/e2e/content' },
      url: `${fixturesURL}/__fixtures__/list`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
})
