/**
 * Intrinsic size of a local image, read with sharp at build time and cached
 * per file. Shared by the Markdown pipeline (`rehype-image-figures.ts`) and
 * the components that render a `public/` image by URL (the title picture,
 * the h-card avatar), so every such `<img>` gets `width`/`height` and
 * reserves its box before the file arrives.
 *
 * Plain Node (the pipeline also runs under `scripts/rss.ts`): relative
 * imports only.
 */
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import sharp from 'sharp'

export interface ImageSize {
  width: number
  height: number
}

const cache = new Map<string, Promise<ImageSize | undefined>>()

function isInside(root: string, path: string) {
  const rel = relative(root, path)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * The file behind `src`: root-relative URLs resolve in `public/`, relative
 * ones next to `fromFile`. Remote and `data:` URLs, and anything that would
 * escape those roots, have none.
 */
export function localImagePath(src: string, fromFile?: string): string | undefined {
  const clean = src.split(/[?#]/, 1)[0]
  if (!clean || /^(?:[a-z]+:)?\/\//i.test(src) || src.startsWith('data:')) return
  if (!clean.startsWith('/') && !fromFile) return

  const workspace = resolve('.')
  const publicRoot = resolve('public')
  let path: string
  try {
    const decoded = decodeURIComponent(clean)
    path = decoded.startsWith('/')
      ? resolve(publicRoot, decoded.slice(1))
      : resolve(dirname(fromFile!), decoded)
  } catch {
    return
  }

  const allowedRoot = clean.startsWith('/') ? publicRoot : workspace
  return isInside(allowedRoot, path) ? path : undefined
}

/** Width and height of the file at `path` (EXIF orientation applied), or undefined. */
export function fileImageSize(path: string): Promise<ImageSize | undefined> {
  let pending = cache.get(path)
  if (!pending) {
    pending = sharp(path)
      .metadata()
      .then(({ autoOrient: { width, height } }) =>
        width && height ? { width, height } : undefined,
      )
      .catch(() => undefined)
    cache.set(path, pending)
  }
  return pending
}

/** Size of the image a `src` points at (see `localImagePath`), or undefined. */
export async function imageSize(src: string, fromFile?: string) {
  const path = localImagePath(src, fromFile)
  return path ? fileImageSize(path) : undefined
}
