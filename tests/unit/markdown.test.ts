/**
 * The shared Markdown pipeline (src/utils/markdown-pipeline.ts), site and
 * feed: one named test per syntax fixture (./markdown/fixtures.ts). The real
 * content goes through `pnpm lint:md` and the tests of the built site.
 */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { createMarkdownProcessor } from '@astrojs/markdown-remark'
import { toRecords } from '../../src/content-model/record.ts'
import { buildSite } from '../../src/content-model/site.ts'
import { articleSchema } from '../../src/utils/content-schema.ts'
import { createSiteRehypePlugins, remarkPlugins } from '../../src/utils/markdown-pipeline.ts'
import { fixtures } from './markdown/fixtures.ts'
import { CUSTOM_TAG_RE, FEED_INTERACTIVE_RE, render, renderError } from './markdown/render.ts'

test('ArticleLinks joins the opening lines of the body even with both summaries set', async () => {
  const [article] = toRecords([
    {
      collection: 'articles',
      locale: 'en',
      slug: 'example',
      file: 'src/content/articles/en/example.md',
      data: articleSchema.parse({
        title: 'Example',
        lang: 'en',
        description: 'Short description',
        excerpt: 'Manual excerpt',
      }),
      body: '[[toc]]\n\nFirst **line**  \r\nsecond line.\n\n[Next](https://example.com) paragraph.',
    },
  ])
  const processor = await createMarkdownProcessor({
    remarkPlugins: [...remarkPlugins],
    rehypePlugins: createSiteRehypePlugins(() => buildSite([article])),
  })
  const { code } = await processor.render('<ArticleLinks links="example" />')
  assert.match(
    code,
    /class="article-link-excerpt">First line second line\. Next paragraph\.<\/span>/,
  )
})

describe('markdown fixtures', () => {
  for (const fixture of fixtures) {
    const mode = fixture.feed ? 'feed' : 'site'
    test(`${fixture.name} (${mode})`, async () => {
      if (fixture.rejects) {
        const error = await renderError(fixture.input, fixture)
        assert.ok(error instanceof Error, 'expected the render to fail')
        assert.match(error.message, fixture.rejects)
        return
      }
      const html = await render(fixture.input, fixture)
      for (const pattern of fixture.match ?? []) assert.match(html, pattern)
      for (const pattern of fixture.noMatch ?? []) assert.doesNotMatch(html, pattern)
      fixture.check?.(html)
      assert.doesNotMatch(html, CUSTOM_TAG_RE, 'custom tag left unrendered')
      if (fixture.feed) assert.doesNotMatch(html, FEED_INTERACTIVE_RE, 'interactive markup in feed')
    })
  }
})
