/**
 * Which page a mistyped address meant, by spelling: Pagefind looks for words in
 * texts and forgives few typos. The page list and the DOM are
 * src/scripts/not-found.ts.
 */
import { fold, words } from './engine.ts'

/** Below this the resemblance is chance: `login` and `colophon` share 0.38. */
const THRESHOLD = 0.6
/** Runners-up this close to the best match are offered beside it. */
const MARGIN = 0.2
const MAX_MATCHES = 3

/** Edits between two strings; swapped neighbours count as one. */
function distance(a: string, b: string) {
  const rows = [Array.from({ length: b.length + 1 }, (_, column) => column)]
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const changed = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(rows[i - 1][j] + 1, row[j - 1] + 1, rows[i - 1][j - 1] + changed)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1)
    }
    rows.push(row)
  }
  return rows[a.length][b.length]
}

const similarity = (a: string, b: string) => 1 - distance(a, b) / Math.max(a.length, b.length, 1)

/** The parts of an address after its locale, decoded, last one first. */
export function addressParts(path: string, locales: readonly string[]) {
  const parts = path.split('/').filter(Boolean)
  if (locales.includes(parts[0])) parts.shift()
  return parts.reverse().map((part) => {
    try {
      return decodeURIComponent(part)
    } catch {
      return part
    }
  })
}

/** 0 to 1. Whole names catch a typo; word by word, a changed order or a missing part. */
function score(asked: string[], names: readonly string[]) {
  const known = names.map((name) => words(fold(name)))
  const whole = Math.max(...known.map((name) => similarity(asked.join('-'), name.join('-'))))
  const all = known.flat()
  // Weighted by length, or a shared "is" would outweigh the word that differs.
  const letters = asked.reduce((sum, word) => sum + word.length, 0)
  const byWord = asked.reduce(
    (sum, word) => sum + word.length * Math.max(0, ...all.map((other) => similarity(word, other))),
    0,
  )
  // Just under an exact name, which wins a tie.
  return Math.max(whole, (byWord / letters) * 0.95)
}

/** The candidates whose names resemble `asked`, best first; none when nothing does. */
export function closest<T extends { names: readonly string[] }>(asked: string, candidates: T[]) {
  const query = words(fold(asked.replace(/\.html?$/, '')))
  if (!query.length) return []
  const ranked = candidates
    .map((candidate) => ({ candidate, score: score(query, candidate.names) }))
    .filter((match) => match.score >= THRESHOLD)
    .sort((a, b) => b.score - a.score)
  return ranked
    .filter((match) => match.score >= ranked[0].score - MARGIN)
    .slice(0, MAX_MATCHES)
    .map((match) => match.candidate)
}

/** The words of an address worth a text search; none for `404` or `wp-login.php`. */
export function searchableWords(asked: string) {
  if (/\.\w+$/.test(asked)) return []
  return words(asked).filter((word) => word.length > 2 && /\p{L}/u.test(word))
}

/**
 * Whether a text really has every word, endings aside. Search shortens a word
 * until something matches: fine under a field the reader is typing in, noise
 * on a page that claims to know what they meant.
 */
export function mentions(text: string, query: string[]) {
  const present = words(fold(text))
  return query.every((word) => {
    // A short word has no ending to spare: `login` would find "logic".
    const stem = fold(word).slice(0, Math.max(5, Math.ceil(word.length * 0.75)))
    return present.some((other) => other.startsWith(stem))
  })
}
