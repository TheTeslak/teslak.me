import type { Page } from '@playwright/test'
import { catalog } from '../../photos/catalog.ts'
import { expect, expectLocked, expectUnlocked, fixtureArticle, test, visit } from './fixtures.ts'

const overlay = (page: Page) => page.locator('.photo-lightbox-overlay')
const position = (page: Page) => page.locator('.photo-lightbox-position')

test.describe('photo viewer', { tag: '@phone' }, () => {
  test('opens from the gallery, moves between photos, and closes where the reader was', async ({
    page,
  }) => {
    await visit(page, '/en/photos')
    const trigger = page.locator('.photos button.photo-hover').nth(5)
    await trigger.scrollIntoViewIfNeeded()
    const before = await page.evaluate(() => window.scrollY)
    await trigger.click()
    await expect(page.locator('.pswp')).toHaveAttribute('data-ready', 'true')
    await expect(position(page)).toHaveText(`6 / ${catalog.length}`)
    await expectLocked(page)
    await page.keyboard.press('ArrowRight')
    await expect(position(page)).toHaveText(`7 / ${catalog.length}`)
    // The site's own ←/→ navigation is off behind the viewer.
    expect(page.url()).toMatch(/\/en\/photos$/)
    await page.keyboard.press('Escape')
    await expect(overlay(page)).toHaveCount(0)
    await expectUnlocked(page)
    await expect(trigger).toBeFocused()
    const after = await page.evaluate(() => window.scrollY)
    expect(Math.abs(after - before), 'reading position kept').toBeLessThanOrEqual(2)
  })

  test('opens from an image in an article with the keyboard', async ({ page, fixturesURL }) => {
    await visit(page, fixturesURL + fixtureArticle)
    const image = page.locator('article img[role="button"]').first()
    await image.scrollIntoViewIfNeeded()
    await image.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('.pswp')).toHaveAttribute('data-ready', 'true')
    await page.keyboard.press('Escape')
    await expect(overlay(page)).toHaveCount(0)
    await expect(image).toBeFocused()
  })
})
