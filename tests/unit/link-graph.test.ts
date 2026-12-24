/**
 * The article link graph (src/utils/link-graph.ts): which links in a Markdown
 * body count, and the order they are kept in. Slugs are made up; the graph
 * only knows the slugs it is given.
 */
import type { LinkGraphSource } from '../../src/utils/link-graph.ts'
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { buildArticleLinkGraph } from '../../src/utils/link-graph.ts'

const targets = ['alpha', 'beta', 'gamma', 'delta'].map((slug) => ({ slug, body: '' }))

function outgoing(body: string, extra: LinkGraphSource[] = []) {
  const graph = buildArticleLinkGraph([{ slug: 'source', body }, ...targets, ...extra])
  return graph.outgoingLinks.get('source')
}

describe('link graph', () => {
  test('a link inside inline code is not a link', () => {
    assert.deepEqual(outgoing('Write `[x](/en/alpha)` or `<a href="/en/beta">`.'), [])
  })

  test('a reference link resolves through its definition', () => {
    const body = [
      'See [the post][ref] and [beta].',
      '',
      '[ref]: /en/alpha',
      '[beta]: <ru/beta>',
    ].join('\n')
    assert.deepEqual(outgoing(body), ['alpha', 'beta'])
  })

  test('an authored HTML anchor counts, inline and in a block', () => {
    const body = [
      'Inline <a class="x" href="/en/alpha">anchor</a>.',
      '',
      '<div>',
      '  <a href="/de/beta">block</a>',
      '</div>',
    ].join('\n')
    assert.deepEqual(outgoing(body), ['alpha', 'beta'])
  })

  test('custom inline syntax around a link keeps the link', () => {
    assert.deepEqual(outgoing('==see [x](/en/alpha)== and [[y](/en/beta)]{.muted}'), [
      'alpha',
      'beta',
    ])
  })

  test('external, in-page and unknown links and self-links are dropped', () => {
    const body =
      '[a](https://example.com/en/alpha) [b](#beta) [c](/en/unknown) [d](/en/source) [e](/en/gamma?x#y)'
    assert.deepEqual(outgoing(body), ['gamma'])
  })

  test('parents are listed in the order the sources come in', () => {
    const graph = buildArticleLinkGraph([
      { slug: 'second', body: '[t](/en/alpha)' },
      { slug: 'first', body: '[t](/ru/alpha)' },
      { slug: 'second', body: '[t](/de/alpha)' },
      ...targets,
    ])
    assert.deepEqual(graph.incomingLinks.get('alpha'), ['second', 'first'])
  })
})
