import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHeadingIdFactory } from '../../src/utils/heading-ids.ts'

test('heading links preserve Cyrillic and fold Latin accents across all six locales', () => {
  const id = createHeadingIdFactory()
  assert.equal(id('Мой сайт — всё о нём'), 'мой-сайт-всё-о-нём')
  assert.equal(id('Article cards (ArticleLinks)'), 'article-cards-articlelinks')
  assert.equal(id('Übersetzungsmethodik'), 'ubersetzungsmethodik')
  assert.equal(id('Metodología de traducción'), 'metodologia-de-traduccion')
  assert.equal(id('Méthodologie de traduction'), 'methodologie-de-traduction')
  assert.equal(id('Metodologia de tradução'), 'metodologia-de-traducao')
})

test('equivalent headings share a counter and empty or numeric headings stay linkable', () => {
  const id = createHeadingIdFactory()
  assert.equal(id('Никнейм'), 'никнейм')
  assert.equal(id('Никнейм'.normalize('NFD')), 'никнейм-1')
  assert.equal(id('2026 год'), '_2026-год')
  assert.equal(id('...'), 'heading')
})
