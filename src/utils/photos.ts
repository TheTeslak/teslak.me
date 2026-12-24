/** Committed gallery assets are served directly from public/photos/. */
import type { Photo, PhotoCache } from '../../photos/model.ts'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { catalog } from '../../photos/catalog.ts'
import generated from '../../photos/generated.json' with { type: 'json' }
import { assemblePhotos, validateCatalog } from '../../photos/model.ts'

const photoCache: PhotoCache = generated

export interface LibraryPhoto extends Photo {
  /** Stable id (catalog id or file name without extension). */
  id: string
  url: string
  thumbnailUrl: string
  width: number
  height: number
}

function toUrl(relative: string) {
  return `/photos/${relative.split('/').map(encodeURIComponent).join('/')}`
}

let loaded: LibraryPhoto[] | undefined

/** The gallery and Markdown share the same verified photos in catalog order. */
export function getPhotos(): LibraryPhoto[] {
  if (loaded) return loaded
  validateCatalog(catalog)
  const dir = resolve('public/photos')
  const urls: Record<string, string> = {}
  const thumbs: Record<string, string> = {}
  for (const { file } of catalog) {
    if (existsSync(join(dir, file))) urls[`./${file}`] = toUrl(file)
    const metadata = Object.hasOwn(photoCache.images, file) ? photoCache.images[file] : undefined
    const thumb = metadata && `thumbs/${metadata.thumbnailFile}`
    if (thumb && existsSync(join(dir, thumb))) thumbs[`./${thumb}`] = toUrl(thumb)
  }
  loaded = assemblePhotos(catalog, urls, photoCache, thumbs).map((photo) => ({
    ...photo,
    id: photo.name,
  }))
  return loaded
}
