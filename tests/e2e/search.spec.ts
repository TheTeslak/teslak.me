import { loadSite } from '../../src/content-model/from-fs.ts'
import { expect, test, visit } from './fixtures.ts'

test.describe('lists', { tag: '@desktop' }, () => {
  test('search finds a page, links into the reader’s locale, and Escape returns focus', async ({
    page,
  }) => {
    // Finds are English only; the Russian reader gets the Russian alias.
    const site = await loadSite()
    const find = site
      .routes('finds')
      .find((route) => route.locale === 'ru' && route.record.visible)!
    await visit(page, '/ru/notes')
    const openButton = page.locator('[data-search-open]')
    const input = page.locator('[data-search-input]')
    await openButton.click()
    await expect(input).toBeFocused()
    await input.fill(find.record.title)
    const card = page
      .locator('.search-result-card')
      .filter({ has: page.locator(`.search-result-link[href="${find.path}"]`) })
    await expect(card).toBeVisible()
    await expect(card.locator('.search-result-section').first()).toHaveAttribute(
      'href',
      new RegExp(`^${find.path}#.+`),
    )
    await input.fill('zzqxjv')
    await expect(page.locator('[data-search-status]')).toBeVisible()
    await expect(page.locator('[data-search-results] a')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(input).toBeHidden()
    await expect(openButton).toBeFocused()
  })

  test('the only-my-language filter hides other-language entries and is remembered', async ({
    page,
    fixturesURL,
  }) => {
    const foreign = page.locator('[data-post-lang]:not([data-post-lang="ru"])')
    await visit(page, `${fixturesURL}/__fixtures__/list`)
    await expect(foreign.first()).toBeVisible()
    const filter = page.locator('[data-language-filter]')
    await filter.click()
    await expect(filter).toHaveAttribute('aria-pressed', 'true')
    await expect(foreign.first()).toBeHidden()
    await page.reload()
    await expect(filter).toHaveAttribute('aria-pressed', 'true')
    await expect(foreign.first()).toBeHidden()
  })
})

test('a 404 suggests a close match or just the way home @desktop', async ({ page }) => {
  const site = await loadSite()
  const route = site
    .routes('articles')
    .find(({ locale, record, slug }) => locale === 'en' && record.visible && slug.length > 8)!
  const suggestions = page.locator('[data-not-found-suggestions]')
  await visit(page, route.path.slice(0, -3) + route.path.slice(-2))
  const first = suggestions.locator('a:visible').first()
  await expect(first).toHaveAttribute('href', route.path)
  await first.click()
  await expect(page).toHaveURL(new RegExp(`${route.path}$`))

  await visit(page, '/en/zzqxjv')
  await expect(page.locator('main a[href="/en"]')).toBeVisible()
  await expect(suggestions).toBeHidden()
})
