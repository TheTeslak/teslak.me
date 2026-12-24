/**
 * The directories content is read from, each laid out as
 * `<collection>/<locale>/<slug>.md`. Astro's collections and the filesystem
 * reader both take the list from here: a file only one of them saw would stop
 * the build (`from-astro.ts`).
 *
 * `CONTENT_ROOTS` (comma-separated) replaces the default for one run.
 * Plain Node: no `~/`, no `astro:*`.
 */
import process from 'node:process'

export const contentRoots: readonly string[] = (process.env.CONTENT_ROOTS || 'src/content')
  .split(',')
  .map((root) => root.trim())
  .filter(Boolean)
