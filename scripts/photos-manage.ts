/**
 * `pnpm photos` — (re)generates thumbnails and `photos/generated.json` from the
 * originals in `public/photos/`. `pnpm photos --check` (`check:photos`) never
 * writes; it fails if any thumbnail or metadata is missing or stale.
 * After Astro copies public assets, --dist verifies and filters only the output.
 */
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { catalog } from '../photos/catalog.ts'
import { listFiles } from './lib/files.ts'
import { processPhotos } from './photos-metadata.ts'

const args = process.argv.slice(2)
if (args.length > 1 || args.some((arg) => arg !== '--check' && arg !== '--dist'))
  throw new Error('Usage: pnpm photos [--check | --dist]')

const dist = args.includes('--dist')
const check = dist || args.includes('--check')
const folder = fileURLToPath(
  new URL(dist ? '../dist/photos/' : '../public/photos/', import.meta.url),
)
const result = await processPhotos(folder, catalog, check, {
  cachePath: fileURLToPath(new URL('../photos/generated.json', import.meta.url)),
})
if (dist) {
  for (const file of listFiles(folder)) {
    if (!result.published.has(file)) await rm(join(folder, file))
  }
} else {
  for (const file of result.uncatalogued)
    console.warn(`[photos] Not in catalog (not displayed): ${file}`)
}
console.log(
  `[photos] ${result.count} photos ${check ? 'checked' : `ready; ${result.generated} generated`}.`,
)
