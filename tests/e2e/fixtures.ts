import type { Page } from '@playwright/test'
import { test as base, expect } from '@playwright/test'

export interface TestOptions {
  /** The `TEST_FIXTURES=1` build (playwright.config.ts), for fixture pages. */
  fixturesURL: string
}

/**
 * Every test starts with the background art off, so nothing depends on
 * a canvas, and fails if the page threw.
 *
 * Tags pick the project: `@phone` (390 × 844, touch) or `@desktop`
 * (1280 × 800); untagged tests run in both.
 */
export const test = base.extend<TestOptions & { pageErrors: string[] }>({
  fixturesURL: ['http://127.0.0.1:4323', { option: true }],
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => {
        // Headless Chromium drops the cross-document crossfade (`@view-transition`
        // in main.css) on a share of navigations and rejects the outgoing page's
        // transition, whatever the page does: moving the opt-in to the first
        // stylesheet or out of its media query changes nothing. The navigation
        // itself completes; only the crossfade is lost.
        if (error.message.includes('ViewTransition opt-in disabled')) return
        errors.push(error.message)
      })
      await use(errors)
      expect(errors, 'uncaught page errors').toEqual([])
    },
    { auto: true },
  ],
  page: async ({ page }, use) => {
    await page.addInitScript(() => localStorage.setItem('dg-art-override', 'none'))
    await use(page)
  },
})

export { expect }

/**
 * tests/e2e/content's article on the fixtures server (`fixturesURL`): an
 * English-only draft with headings, glossary terms, photos and every content
 * component.
 */
export const fixtureArticle = '/en/fixture-article'

/** Load a page and wait until its fonts and scripts have settled. */
export async function visit(page: Page, path: string) {
  await page.goto(path)
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
}

/** The modal stack let go: no scroll lock, nothing inert, no open flag. */
export async function expectUnlocked(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => ({
        overflow: document.body.style.overflow,
        htmlOverflow: document.documentElement.style.overflow,
        inert: !!document.querySelector('main')?.closest('[inert]'),
        modalOpen: document.documentElement.hasAttribute('data-modal-open'),
      })),
    )
    .toEqual({ overflow: '', htmlOverflow: '', inert: false, modalOpen: false })
}

/** The modal stack owns the page: locked, `main` inert, the open flag set. */
export async function expectLocked(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => ({
        overflow: document.body.style.overflow,
        inert: !!document.querySelector('main')?.closest('[inert]'),
        modalOpen: document.documentElement.hasAttribute('data-modal-open'),
      })),
    )
    .toEqual({ overflow: 'hidden', inert: true, modalOpen: true })
}
