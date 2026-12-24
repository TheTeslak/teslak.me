/** One case per visibility rule in docs/development.md. */
import type { PostVisibilityFrontmatter } from '../../src/utils/post-visibility.ts'
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  isDraftPost,
  isPostEligible,
  isPostIndexable,
  isPostRoutable,
  isPostVisible,
} from '../../src/utils/post-visibility.ts'

const date = '2000-01-01'

interface Row {
  row: string
  cases: PostVisibilityFrontmatter[]
  visible: boolean
  marked?: boolean
  aliases: boolean
  feeds: boolean
}

const table: Row[] = [
  {
    row: 'dated blog / note / find',
    cases: [
      { date, type: 'blog' },
      { date, type: 'note' },
      { date, type: 'find' },
    ],
    visible: true,
    aliases: true,
    feeds: true,
  },
  {
    row: 'blog+draft, note+draft',
    cases: [
      { date, type: 'blog+draft' },
      { date, type: 'note+draft' },
    ],
    visible: true,
    marked: true,
    aliases: true,
    feeds: false,
  },
  {
    row: 'clip',
    cases: [{ date, type: 'clip' }],
    visible: true,
    aliases: true,
    feeds: false,
  },
  {
    row: 'draft alone, any hidden',
    cases: [
      { date, type: 'draft' },
      { date, type: 'hidden' },
      { date, type: 'blog+hidden' },
      { date, type: 'note+hidden' },
    ],
    visible: false,
    aliases: false,
    feeds: false,
  },
  {
    row: 'draft: true',
    cases: [
      { date, type: 'blog', draft: true },
      { date, type: 'note', draft: true },
    ],
    visible: false,
    aliases: false,
    feeds: false,
  },
  {
    row: 'no date',
    cases: [{ type: 'blog' }, { type: 'note' }, { type: 'find' }],
    visible: false,
    aliases: false,
    feeds: false,
  },
]

describe('post visibility', () => {
  for (const { row, cases, visible, marked = false, aliases, feeds } of table) {
    test(row, () => {
      for (const frontmatter of cases) {
        const label = JSON.stringify(frontmatter)
        assert.equal(isPostVisible(frontmatter), visible, `${label}: visible`)
        // The 🚧 mark only exists where the post is listed.
        if (visible) assert.equal(isDraftPost(frontmatter.type), marked, `${label}: marked 🚧`)
        assert.equal(isPostRoutable(frontmatter), aliases, `${label}: other-locale aliases`)
        assert.equal(isPostIndexable(frontmatter), feeds, `${label}: feeds, sitemap, robots`)
        // Without a frontmatter `robots`, eligible and indexable are one policy.
        assert.equal(isPostEligible(frontmatter), feeds, `${label}: mandatory noindex`)
      }
    })
  }

  test('robots: … on an indexable post', () => {
    for (const robots of ['noindex, follow', 'NoIndex', 'nofollow, noindex']) {
      const frontmatter = { date, type: 'blog', robots }
      assert.equal(isPostVisible(frontmatter), true, `${robots}: visible`)
      assert.equal(isPostRoutable(frontmatter), true, `${robots}: aliases`)
      assert.equal(isPostIndexable(frontmatter), false, `${robots}: no feeds if noindex`)
      assert.equal(isPostEligible(frontmatter), true, `${robots}: the author's choice, as written`)
    }
    for (const robots of ['index, follow', 'max-image-preview:large']) {
      const frontmatter = { date, type: 'note', robots }
      assert.equal(isPostIndexable(frontmatter), true, `${robots}: still distributed`)
    }
    for (const robots of ['index, follow', 'all']) {
      const frontmatter = { type: 'note', robots }
      assert.equal(isPostEligible(frontmatter), false, `${robots}: cannot index an undated post`)
    }
  })
})

test('a future date does not hide a post', () => {
  assert.equal(isPostIndexable({ date: '2999-01-01', type: 'note' }), true)
})
