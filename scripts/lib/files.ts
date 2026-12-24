/**
 * The two file listings node's `fs.glob` does not give directly: regular files
 * only (it yields directories too) and dotfiles (it never matches them).
 * Paths are relative to the root, `/`-separated and sorted, so callers see the
 * same order on every machine.
 */
import { readdirSync } from 'node:fs'
import { glob } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

const toPosix = (path: string) => path.split(sep).join('/')

/** Regular files matching `pattern` under `cwd`; dot entries are skipped. */
export async function globFiles(
  pattern: string,
  options: { cwd: string; exclude?: string[] },
): Promise<string[]> {
  const files: string[] = []
  for await (const entry of glob(pattern, { ...options, withFileTypes: true }))
    if (entry.isFile())
      files.push(toPosix(relative(options.cwd, join(entry.parentPath, entry.name))))
  return files.sort()
}

/** Every regular file under `dir`, dotfiles and dot directories included. */
export function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => toPosix(relative(dir, join(entry.parentPath, entry.name))))
    .sort()
}
