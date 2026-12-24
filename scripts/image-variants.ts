/**
 * Responsive variants of the article images in `public/images`: an 800 w and
 * a 1600 w copy of every raster image wider than that, so a phone does not download a 2304 px original for a 360 px column.
 * Markdown is untouched: `rehype-image-figures.ts` finds the variants of a
 * `/images/…` `src` in the manifest and writes `srcset`/`sizes`.
 *
 * - Variants go to `public/image-variants/` (git-ignored build output, served
 *   as `/image-variants/…`). Each name carries a hash of the source and the
 *   recipe, so a URL never changes content and can be cached forever
 *   (`public/_headers`); stale files are pruned.
 * - The manifest, `data/image-variants.json`, is committed: intrinsic size
 *   and variant URLs per image, so the Markdown pipeline (site, feeds, unit
 *   tests) knows them without running sharp or this script.
 * - The encoder is the photo library's (`photos-metadata.ts`): AVIF quality
 *   60, effort 5, EXIF orientation applied. Other formats keep their format,
 *   because `srcset` has no fallback for a format the browser cannot decode.
 *
 * Offline, and quick when nothing changed. `pnpm images` (and `dev`) may
 * update the manifest; the build runs `--frozen`: it writes the variant
 * files, which are build output, but fails rather than change the committed
 * manifest.
 */
import type { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import process from 'node:process'
import sharp from 'sharp'
import { atomicWrite } from './photos-metadata.ts'

/** Bump when the widths or encoder settings change: every variant is renamed. */
const RECIPE = 'v1 avif60e5 jpeg80 webp75'
export const VARIANT_WIDTHS = [800, 1600] as const

const sourceDir = resolve('public/images')
const outputDir = resolve('public/image-variants')
const manifestPath = resolve('data/image-variants.json')

const raster = /\.(?:avif|jpe?g|png|webp)$/i
const frozen = process.argv.includes('--frozen')

function encode(image: ReturnType<typeof sharp>, extension: string) {
  switch (extension) {
    case '.avif':
      return image.avif({ quality: 60, effort: 5 })
    case '.webp':
      return image.webp({ quality: 75 })
    case '.png':
      return image.png()
    default:
      return image.jpeg({ quality: 80, mozjpeg: true })
  }
}

interface ImageEntry {
  width: number
  height: number
  /** Source + recipe hash: the entry is reused while it matches. */
  hash: string
  variants: { width: number; src: string }[]
}

let previous = ''
try {
  previous = await fs.readFile(manifestPath, 'utf8')
} catch {}
const cached: Record<string, ImageEntry> = previous ? JSON.parse(previous) : {}

const names = (await fs.readdir(sourceDir, { withFileTypes: true }))
  .filter((entry) => entry.isFile() && raster.test(entry.name))
  .map((entry) => entry.name)
  .sort()

await fs.mkdir(outputDir, { recursive: true })
const exists = (path: string) =>
  fs.access(path).then(
    () => true,
    () => false,
  )
let written = 0

async function processImage(name: string): Promise<[string, ImageEntry]> {
  const key = `/images/${encodeURIComponent(name)}`
  const buffer = await fs.readFile(join(sourceDir, name))
  const hash = createHash('sha256')
    .update(RECIPE)
    .update('\0')
    .update(buffer)
    .digest('hex')
    .slice(0, 10)
  const previousEntry = cached[key]
  if (
    previousEntry?.hash === hash &&
    (
      await Promise.all(
        previousEntry.variants.map((variant) =>
          exists(join(outputDir, decodeURIComponent(variant.src.split('/').pop()!))),
        ),
      )
    ).every(Boolean)
  )
    return [key, previousEntry]

  const { width, height } = (await sharp(buffer).metadata()).autoOrient
  const extension = extname(name).toLowerCase()
  const stem = name.slice(0, -extension.length)
  const variants: ImageEntry['variants'] = []
  for (const target of VARIANT_WIDTHS) {
    if (target >= width) continue
    let output: Buffer
    try {
      output = await encode(sharp(buffer).rotate().resize({ width: target }), extension).toBuffer()
    } catch (error) {
      // e.g. a 10-bit AVIF that sharp's bundled decoder cannot read: the
      // image is still served as authored, with its dimensions.
      console.warn(`[images] ${name}: no variants (${(error as Error).message.split('\n')[0]})`)
      break
    }
    // A re-encode can come out larger than an already well-compressed
    // original; then the original is the better candidate at that width.
    if (output.length >= buffer.length) continue
    const file = `${stem}.${hash}.${target}w${extension}`
    await atomicWrite(join(outputDir, file), output)
    written++
    variants.push({ width: target, src: `/image-variants/${encodeURIComponent(file)}` })
  }
  return [key, { width, height, hash, variants }]
}

// Few images, and sharp's encoder is multi-threaded: all at once.
const manifest = Object.fromEntries(await Promise.all(names.map(processImage)))

const keep = new Set(
  Object.values(manifest).flatMap((entry) =>
    entry.variants.map((variant) => decodeURIComponent(variant.src.split('/').pop()!)),
  ),
)
for (const file of await fs.readdir(outputDir))
  if (!keep.has(file)) await fs.rm(join(outputDir, file), { force: true })

const json = `${JSON.stringify(manifest, null, 2)}\n`
if (frozen && json !== previous) {
  console.error(
    '[images] data/image-variants.json does not match public/images — run `pnpm images` and commit it.',
  )
  process.exit(1)
}
if (json !== previous) await atomicWrite(manifestPath, json)

console.log(
  `[images] ${names.length} images, ${keep.size} variants (${written} written)` +
    `${json !== previous ? '; data/image-variants.json updated — commit it' : ''}`,
)
