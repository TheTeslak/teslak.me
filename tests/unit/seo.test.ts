/** Head metadata policies (src/utils/seo.ts), without a build. */
import type { PageMeta } from '../../src/utils/page-meta.ts'
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { jsonLdText, pageSeo } from '../../src/utils/seo.ts'

const meta = (fields: Partial<PageMeta> = {}): PageMeta => ({
  lang: 'en',
  title: 'Post',
  type: 'blog',
  date: new Date('2024-01-02T00:00:00Z'),
  draft: false,
  canonicalPath: '/en/post',
  isFallback: false,
  indexable: true,
  eligible: true,
  profile: false,
  ...fields,
})

describe('page SEO', () => {
  test('an article lists only its translations; other pages every locale', () => {
    const article = pageSeo({
      path: '/en/post',
      locale: 'en',
      isArticle: true,
      availableLocales: ['en', 'ru'],
      meta: meta(),
    })
    assert.equal(article.hreflangLinks.length, 2)
    assert.equal(article.xDefaultUrl, 'https://teslak.me/en/post')
    assert.equal(pageSeo({ path: '/en/now', locale: 'en' }).hreflangLinks.length, 6)
    assert.equal(pageSeo({ path: '/ru', locale: 'ru' }).xDefaultUrl, 'https://teslak.me/')
  })

  test('JSON-LD: posts, finds, profiles, the home page; none for 404', () => {
    const post = pageSeo({ path: '/en/post', locale: 'en', isArticle: true, meta: meta() })
    assert.equal((post.schemaOrg as { '@type': string })['@type'], 'BlogPosting')
    const profile = pageSeo({
      path: '/en/who-is-teslak',
      locale: 'en',
      isArticle: true,
      meta: meta({ canonicalPath: '/en/who-is-teslak' }),
    })
    assert.equal((profile.schemaOrg as { '@type': string })['@type'], 'ProfilePage')
    assert.ok(Array.isArray(pageSeo({ path: '/en', locale: 'en' }).schemaOrg))
    const find = { path: '/en/finds/x', locale: 'en' as const, isArticle: true, isFind: true }
    const findLd = pageSeo({ ...find, meta: meta({ type: 'find' }) }).schemaOrg as {
      '@type': string
      author: { '@type': string }
    }
    assert.equal(findLd['@type'], 'Article')
    assert.equal(findLd.author['@type'], 'Person')
    assert.equal(pageSeo({ path: '/en/404', locale: 'en', isNotFound: true }).schemaOrg, undefined)
  })

  test('JSON-LD text cannot close its script element', () => {
    assert.doesNotMatch(jsonLdText({ headline: '</script><script>alert(1)' }), /<\/script/i)
  })
})

// post-visibility.test.ts covers which posts qualify. The build checks the
// resulting tags on every page. Exercise the overrides that content may lack.
test('robots respect author preferences within the indexing policy', () => {
  const robots = (fields: Partial<PageMeta>) =>
    pageSeo({ path: '/en/post', locale: 'en', isArticle: true, meta: meta(fields) }).robots
  const restricted = { indexable: false, eligible: false }

  assert.equal(robots({ robots: 'max-image-preview:large' }), 'max-image-preview:large')
  assert.equal(robots({ indexable: false, robots: 'noindex, follow' }), 'noindex, follow')
  assert.equal(
    robots({ ...restricted, robots: 'index, follow, noarchive' }),
    'noindex, nofollow, noarchive',
  )
  assert.equal(robots({ ...restricted, isFallback: true }), 'noindex, follow')
  assert.equal(robots({ ...restricted, isFallback: true, draft: true }), 'noindex, nofollow')
})
