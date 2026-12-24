import { expect, expectUnlocked, test, visit } from './fixtures.ts'

test(
  'the mobile menu is an inline disclosure: opens, takes focus, closes on Escape',
  { tag: '@phone' },
  async ({ page }) => {
    await visit(page, '/en')
    const trigger = page.locator('.mobile-menu-btn')
    const expander = page.locator('.mobile-menu-expander')
    await expect(expander).toHaveAttribute('inert', '')

    await trigger.click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(expander).not.toHaveAttribute('inert')
    // Not a modal: the page stays scrollable.
    await expectUnlocked(page)
    await page.keyboard.press('Tab')
    await expect(page.locator('.mobile-menu-links a').first()).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(expander).toHaveAttribute('inert', '')
    await expect(trigger).toBeFocused()
  },
)

test(
  'the theme toggle switches the theme and the next page keeps it',
  { tag: '@desktop' },
  async ({ page }) => {
    await visit(page, '/en')
    const html = page.locator('html')
    await expect(html).not.toHaveClass(/\bdark\b/)
    await page.locator('.theme-toggle:visible').click()
    await expect(html).toHaveClass(/\bdark\b/)
    await visit(page, '/en/notes')
    await expect(html).toHaveClass(/\bdark\b/)
  },
)
