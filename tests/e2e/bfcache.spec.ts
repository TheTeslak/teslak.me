import type { Page } from '@playwright/test'
import { test as base, expect, expectLocked, expectUnlocked, visit } from './fixtures.ts'

/**
 * The back/forward cache (CLAUDE.md, "Navigation is native"): a page left
 * with a modal open comes back from the cache with nothing open and nothing
 * locked, and its modals still work. `modal-stack.ts` and `photo-viewer.ts`
 * release everything on `pagehide`.
 *
 * Playwright launches Chromium with `--disable-back-forward-cache`, so these
 * tests start a browser of their own without that flag, and fail unless the
 * page really was restored from the cache (`pageshow` with `persisted`).
 */
const test = base.extend<{ cachingPage: Page }>({
  cachingPage: async ({ playwright, launchOptions, baseURL, viewport, hasTouch }, use) => {
    const browser = await playwright.chromium.launch({
      ...launchOptions,
      ignoreDefaultArgs: ['--disable-back-forward-cache'],
    })
    try {
      const context = await browser.newContext({
        baseURL,
        viewport,
        hasTouch,
        colorScheme: 'light',
        reducedMotion: 'reduce',
      })
      await context.addInitScript(() => {
        localStorage.setItem('dg-art-override', 'none')
        window.addEventListener('pageshow', (event) => {
          ;(window as Window & { restored?: boolean }).restored = event.persisted
        })
      })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await use(page)
      expect(errors, 'uncaught page errors').toEqual([])
    } finally {
      await browser.close()
    }
  },
})

/** Leave for another page, come back, and require a cache restore. */
async function awayAndBack(page: Page) {
  await page.goto('/en/notes')
  // A restore fires no `load`; `commit` is all a cached page sends.
  await page.goBack({ waitUntil: 'commit' })
  await expect
    .poll(
      () => page.evaluate(() => (window as Window & { restored?: boolean }).restored),
      'the page came back from the back/forward cache',
    )
    .toBe(true)
}

test.describe('back/forward cache', { tag: '@phone' }, () => {
  test('a page left with the photo viewer open comes back unlocked', async ({
    cachingPage: page,
  }) => {
    await visit(page, '/en/photos')
    const trigger = page.locator('.photos button.photo-hover').first()
    await trigger.click()
    await expect(page.locator('.pswp')).toHaveAttribute('data-ready', 'true')
    await expectLocked(page)

    await awayAndBack(page)
    await expect(page.locator('.photo-lightbox-overlay')).toHaveCount(0)
    await expectUnlocked(page)

    await trigger.click()
    await expect(page.locator('.pswp')).toHaveAttribute('data-ready', 'true')
    await page.keyboard.press('Escape')
    await expect(page.locator('.photo-lightbox-overlay')).toHaveCount(0)
    await expectUnlocked(page)
  })
})
