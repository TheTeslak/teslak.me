import { expect, fixtureArticle, test, visit } from './fixtures.ts'

test('switching article actions changes what gets copied @phone', async ({
  page,
  context,
  fixturesURL,
}) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await visit(page, fixturesURL + fixtureArticle)
  const copy = page.locator('.article-actions [data-copy]:visible')
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  await page.locator('[aria-controls="article-write"]').tap()
  await copy.tap()
  await expect.poll(clipboard).toContain('@')

  await page.locator('[aria-controls="article-subscribe"]').tap()
  await copy.tap()
  await expect.poll(clipboard).toMatch(/\/feed\.xml$/)
})

test('keyboard users can leave the choices and return to the trigger @desktop', async ({
  page,
  fixturesURL,
}) => {
  await visit(page, fixturesURL + fixtureArticle)
  const write = page.locator('[aria-controls="article-write"]')
  const subscribe = page.locator('[aria-controls="article-subscribe"]')
  await write.press('Space')
  await expect(page.locator('#article-write a').first()).toBeFocused()
  await page.locator('#article-write [data-copy]').press('Tab')
  await expect(subscribe).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(write).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(subscribe).toBeFocused()
})
