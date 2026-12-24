/**
 * What the 404 page suggests (src/search/closest.ts): a typo finds its page,
 * and an address that resembles nothing gets no wrong guess.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addressParts, closest, mentions, searchableWords } from '../../src/search/closest.ts'

const candidates = [
  ['articles', 'Статьи', '/blog', '/posts'],
  ['notes', 'Заметки'],
  ['photos', 'Фото'],
  ['long-winter-walks', 'Долгие зимние прогулки'],
  ['who-is-it', 'Кто это'],
].map((names) => ({ names }))
const guess = (path: string) =>
  closest(addressParts(path, ['en', 'ru'])[0], candidates).map(({ names }) => names[0])

for (const [path, expected] of [
  ['/ru/artcles', 'articles'],
  ['/ru/blog', 'articles'],
  ['/ru/long-witner-walks', 'long-winter-walks'],
  ['/walks-winter-long/', 'long-winter-walks'],
  ['/ru/winter', 'long-winter-walks'],
  ['/en/2024/long-winter-walks.html', 'long-winter-walks'],
  [`/ru/${encodeURIComponent('долгие-зимнии')}`, 'long-winter-walks'],
])
  test(`${path} suggests ${expected}`, () => assert.equal(guess(path)[0], expected))

for (const path of ['/wp-admin', '/ru/login', '/is-login', '/ru/qwerty', '/ru/404', '/ru/%E0%A4%A'])
  test(`${path} suggests nothing`, () => assert.deepEqual(guess(path), []))

test('a text counts only when it has every word, endings aside', () => {
  assert.equal(mentions('О языках и мышлении', searchableWords('язык-и-мышление')), true)
  assert.equal(mentions('Логика и числа', searchableWords('логин')), false)
  assert.deepEqual(searchableWords('wp-login.php'), [])
})
