import AxeBuilder from '@axe-core/playwright'
import { expect, fixtureArticle, test, visit } from './fixtures.ts'

/**
 * An axe-core scan (WCAG 2.x A and AA rules) of the home page, the fixture
 * article (every content component) and the photo gallery. Serious and
 * critical violations fail the test; minor and moderate ones do not.
 *
 * Colour contrast is not checked: the light greys of the sub-nav, the filter
 * and secondary text are a deliberate design choice of the owner.
 */
const pages = ['/en', fixtureArticle, '/en/photos']

test('accessibility of the home page, article and gallery @desktop', async ({
  page,
  fixturesURL,
}) => {
  for (const path of pages) {
    await test.step(path, async () => {
      await visit(page, path === fixtureArticle ? fixturesURL + path : path)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .disableRules(['color-contrast'])
        .analyze()
      const blocking = violations
        .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
        .map((violation) => ({
          rule: violation.id,
          impact: violation.impact,
          help: violation.help,
          nodes: violation.nodes.map((node) => node.target.join(' ')),
        }))
      expect.soft(blocking, path).toEqual([])
    })
  }
})
