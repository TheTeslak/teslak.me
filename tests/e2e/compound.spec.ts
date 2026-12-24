import type { Page } from '@playwright/test'
import { expect, test, visit } from './fixtures.ts'

/** A compound article (`src/scripts/compound.ts`): four parts, one text. */
const hub = '/ru/demo-iceland'
const economy = `${hub}-economy`
const energy = `${hub}-energy`

const topOf = (page: Page, part: string) =>
  page
    .locator(`[data-part="${part}"]`)
    .evaluate((element) => Math.round(element.getBoundingClientRect().top))
const pathOf = (page: Page) => decodeURIComponent(new URL(page.url()).pathname)

test('a part opens in place, and the address follows the reading @phone', async ({
  page,
  fixturesURL,
}) => {
  // The part's own page, before the rest joins, is where the text must stay.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/parts/ru/**', async (route) => {
    await held
    await route.continue()
  })
  await visit(page, fixturesURL + economy)
  await expect(page.locator('[data-part]')).toHaveCount(1)
  const before = await topOf(page, 'demo-iceland-economy')
  release()
  await expect(page.locator('[data-part]')).toHaveCount(5)
  await expect(page.locator('[data-part-fallback]')).toHaveCount(0)
  expect(Math.abs((await topOf(page, 'demo-iceland-economy')) - before)).toBeLessThanOrEqual(1)
  // The part above is on the page, over the heading.
  expect(await topOf(page, 'demo-iceland-land')).toBeLessThan(0)

  const entries = await page.evaluate(() => history.length)
  await page
    .locator('[data-part="demo-iceland-energy"]')
    .evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top - 60))
  await expect.poll(() => pathOf(page)).toBe(energy)
  await expect(page).toHaveTitle(/^Энергия из-под земли/)
  await expect(page.locator('[data-lang="en"]')).toHaveAttribute('data-current-path', energy)
  expect(await page.evaluate(() => history.length)).toBe(entries)

  // A reload opens the page of that part, with the text where it was.
  const readingPosition = await topOf(page, 'demo-iceland-energy')
  await page.reload()
  await expect(page.locator('[data-part]')).toHaveCount(5)
  await expect
    .poll(async () => Math.abs((await topOf(page, 'demo-iceland-energy')) - readingPosition))
    .toBeLessThan(20)

  // One footer, after everything.
  await expect(page.locator('.article-actions')).toHaveCount(1)
})

test('one table of contents opens at the part being read @desktop', async ({
  page,
  fixturesURL,
}) => {
  await visit(page, fixturesURL + economy)
  await expect(page.locator('[data-part]')).toHaveCount(5)
  const toc = page.locator('[data-scroll-toc]')
  const visible = toc.locator('[data-toc-id]:not([hidden])')
  // Five parts and the three headings of this one.
  await expect(visible).toHaveCount(8)
  await toc.hover()
  // Two parts have a heading of this name; each keeps its own address.
  await toc.locator('[data-toc-id="part--demo-iceland-language"]').click()
  await expect.poll(() => pathOf(page)).toBe(`${hub}-language`)
  await expect(visible).toHaveCount(8)
  await expect(toc.locator('.is-h3[data-toc-group="demo-iceland-language"]:visible')).toHaveCount(3)
  const ids = await page
    .locator('[data-part] [id]')
    .evaluateAll((elements) => elements.map((element) => element.id))
  expect(new Set(ids).size).toBe(ids.length)
})

test('a part reads and leads on without the rest @desktop', async ({ browser, fixturesURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(fixturesURL + economy)
  await expect(page.locator('[data-part]')).toHaveCount(1)
  await expect(page.locator('[data-part-fallback] a')).toHaveCount(2)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new RegExp(`${economy}$`),
  )
  await context.close()
})
