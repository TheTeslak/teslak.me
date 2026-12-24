import { expect, fixtureArticle, test, visit } from './fixtures.ts'

test.describe('pointer motion', { tag: '@desktop' }, () => {
  test.use({ reducedMotion: 'no-preference' })

  test('opening lines animate on arrival and reload, but stay visible between pages', async ({
    page,
  }) => {
    const opening = page.locator('.slide-enter-content > :first-child')
    await visit(page, '/en/now')
    await expect(opening).toHaveCSS('animation-name', 'slide-enter')

    await page.locator('[data-logo-link]').click()
    await page.waitForURL('**/en')
    await expect(opening).toHaveCSS('animation-name', 'none')
    await expect(opening).toHaveCSS('opacity', '1')

    await page.reload()
    await expect(opening).toHaveCSS('animation-name', 'slide-enter')
  })

  test('article cards transition the entire surface in both directions', async ({
    page,
    fixturesURL,
  }) => {
    await visit(page, fixturesURL + fixtureArticle)
    const card = page.locator('.article-link-card').first()
    await card.scrollIntoViewIfNeeded()
    await page.mouse.move(640, 5)
    const properties = await card.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        border: style.borderBottomColor === style.borderTopColor,
        transitions: style.transitionProperty.split(', '),
      }
    })
    expect(properties.border).toBe(true)
    expect(properties.transitions).toEqual(['opacity', 'background-color', 'border-color'])
    await card.hover()
    await expect(card).toHaveCSS('transition-duration', '0.16s')
    await expect(card).toHaveCSS('opacity', '1')
    await page.mouse.move(640, 5)
    await expect(card).toHaveCSS('transition-duration', '0.25s')
    await expect(card).toHaveCSS('opacity', '0.9')
  })

  test('list tabs animate opacity and the active tab stays bright', async ({ page }) => {
    await visit(page, '/en/articles')
    const tab = page.locator('.subnav-tab:not(.is-active)').first()
    await tab.hover()
    await expect(tab).toHaveCSS('transition-property', 'opacity')
    await expect(tab).toHaveCSS('opacity', '0.6')
    await page.locator('.subnav-tab.is-active').hover()
    await expect(page.locator('.subnav-tab.is-active')).toHaveCSS('opacity', '1')
    await expect(tab).toHaveCSS('opacity', '0.3')
  })

  test('glossary notes can reopen and the pin settles on hover', async ({ page, fixturesURL }) => {
    await visit(page, fixturesURL + fixtureArticle)
    const terms = page.locator('[data-glossary-term]')
    const note = page.locator('.margin-note')
    await terms.first().hover()
    await expect(note).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(note).toHaveAttribute('inert', '')
    await terms.nth(1).click()
    await expect(note).not.toHaveAttribute('inert', '')
    const pin = note.locator('.margin-note-pin')
    await pin.hover()
    await expect(pin).toHaveCSS('animation-name', 'none')
    await expect(pin).toHaveCSS('opacity', '1')
    await pin.click()
    await expect(note).toBeHidden()
  })
})

test('touch does not leave a card highlighted @phone', async ({ page, fixturesURL }) => {
  await visit(page, fixturesURL + fixtureArticle)
  const card = page.locator('.article-link-card').first()
  await card.evaluate((el) =>
    el.addEventListener('click', (event) => event.preventDefault(), { once: true }),
  )
  await card.tap()
  await expect(card).toHaveCSS('opacity', '0.9')
  await expect(card).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('reduced motion keeps the pinned glossary icon still @desktop', async ({
  page,
  fixturesURL,
}) => {
  await visit(page, fixturesURL + fixtureArticle)
  await page.locator('[data-glossary-term]').first().click()
  const pin = page.locator('.margin-note-pin')
  await pin.hover()
  await expect(pin).toHaveCSS('transform', 'none')
  await expect(pin).toHaveCSS('opacity', '1')
})
