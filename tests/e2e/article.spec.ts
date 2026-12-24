import { expect, expectLocked, expectUnlocked, fixtureArticle, test, visit } from './fixtures.ts'

/** The two sheets go through `src/scripts/modal-stack.ts`, like the photo viewer. */
test.describe('article on a phone', { tag: '@phone' }, () => {
  test.beforeEach(({ page, fixturesURL }) => visit(page, fixturesURL + fixtureArticle))

  test('the contents sheet closes on Escape and jumps to the chosen heading', async ({ page }) => {
    const trigger = page.locator('.mobile-action-bar > button')
    const sheet = page.locator('.mobile-toc-sheet')
    await trigger.click()
    await expect(sheet).toBeFocused()
    await expectLocked(page)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expectUnlocked(page)
    await expect(trigger).toBeFocused()

    await trigger.click()
    const item = sheet.locator('.mobile-toc-sheet-item').last()
    const id = await item.getAttribute('data-toc-id')
    await item.click()
    await expect(sheet).toBeHidden()
    await expectUnlocked(page)
    await expect(page.locator(`article [id="${id}"]`)).toBeInViewport()
  })

  test('the glossary sheet keeps focus inside and gives it back', async ({ page }) => {
    const term = page.locator('.glossary-term').first()
    const sheet = page.locator('.glossary-sheet')
    await term.focus()
    await page.keyboard.press('Enter')
    await expect(sheet).toBeFocused()
    await expectLocked(page)
    // The close button is the only control: Tab stays on it.
    for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      await expect(page.locator('.glossary-sheet-close')).toBeFocused()
    }
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expectUnlocked(page)
    await expect(term).toBeFocused()
  })

  test('tapping a heading copies its link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const heading = page.locator('article h2').first()
    await heading.click()
    await expect(page.locator('.heading-copy-toast')).toContainText('copied')
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied.endsWith(`${fixtureArticle}#${await heading.getAttribute('id')}`)).toBe(true)
  })
})
