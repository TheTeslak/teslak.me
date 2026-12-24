// Content images: a lone image paragraph becomes a `<figure>` with a caption, and every `<img>`
// gets its size, loading hints and (on the site) a `srcset`. Plain Node: relative imports only.
import type { Element, Parent, Root, Text } from 'hast'
import type { Plugin } from 'unified'
import type { ImageSize } from './image-dimensions.ts'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { visit } from 'unist-util-visit'
import { imageSize } from './image-dimensions.ts'

/** One entry of `data/image-variants.json` (written by scripts/image-variants.ts). */
export interface ImageVariants extends ImageSize {
  variants: { width: number; src: string }[]
}
export type ImageVariantManifest = Record<string, ImageVariants>

export interface ImageFigureOptions {
  /**
   * `feed`: no `srcset` — feed readers get the plain original `src`, which
   * `scripts/rss.ts` makes absolute. Default `site`.
   */
  mode?: 'site' | 'feed'
  /** Defaults to the committed `data/image-variants.json`; tests pass their own. */
  manifest?: ImageVariantManifest
}

let committedManifest: ImageVariantManifest | undefined
function loadManifest(): ImageVariantManifest {
  if (!committedManifest) {
    const path = resolve('data/image-variants.json')
    committedManifest = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
  }
  return committedManifest!
}

/**
 * The rendered width of a content image, for `sizes`: the prose column is
 * `58ch` of Inter at 20 px (about 732 px, src/styles/prose.css) from 768 px
 * up, and the viewport minus the `<main>` element's `px-7` padding below. A `wide` figure
 * is 120 % of the column from 1024 px (src/styles/markdown.css).
 */
export const PROSE_SIZES = '(min-width: 768px) 732px, calc(100vw - 3.5rem)'
export const WIDE_SIZES =
  '(min-width: 1024px) 878px, (min-width: 768px) 732px, calc(100vw - 3.5rem)'

function hasClass(node: Element | undefined, name: string) {
  const value = node?.properties?.className
  return Array.isArray(value) && value.includes(name)
}

/**
 * `srcset`/`sizes` from the variants, plus the original at its own width so
 * a wide retina screen still gets full resolution. `data-photo-full` keeps
 * the original URL for the photo viewer, which would otherwise open
 * `currentSrc` — whichever variant the browser picked for the column.
 */
function addVariants(img: Element, entry: ImageVariants, wide: boolean) {
  const props = img.properties
  if (!entry.variants.length || props.srcSet !== undefined) return
  const src = String(props.src)
  props.srcSet = [
    ...entry.variants.map((variant) => `${variant.src} ${variant.width}w`),
    `${src} ${entry.width}w`,
  ].join(', ')
  props.sizes = wide ? WIDE_SIZES : PROSE_SIZES
  props.dataPhotoFull = src
}

/**
 * Image authoring contract, options in the alt text plus the Markdown title:
 *
 *   ![Alt](/image.avif)                              caption = alt
 *   ![Detailed alt|caption=Short caption](/image.avif)
 *   ![Alt|no-caption](/image.avif)                   no <figcaption>
 *   ![Alt|wide|caption=Short caption](/image.avif)   wide layout
 *   ![Detailed alt | wide](/image.avif "Caption")    title = caption
 *
 * Options after the first `|` are order-independent. The visible caption is,
 * in order: none with `no-caption`; `caption=…`; the Markdown title; the alt.
 * `wide` is the only layout modifier.
 *
 * Delivery, for every `<img>` in the document: `width`/`height` (so the box
 * is reserved before the file arrives), `loading="lazy"` on all but the first
 * (which may be the largest paint), and, for `public/images` files that have
 * variants, `srcset`/`sizes`/`data-photo-full` — on the site only.
 */
const rehypeImageFigures: Plugin<[ImageFigureOptions?], Root> = (options = {}) => {
  const mode = options.mode ?? 'site'
  return async (tree, file) => {
    const manifest = options.manifest ?? loadManifest()
    const variantsOf = (src: unknown) =>
      typeof src === 'string' && Object.hasOwn(manifest, src) ? manifest[src] : undefined
    let imageCount = 0
    const dimensionTasks: Promise<void>[] = []
    const filePath = String(file?.path ?? file?.history?.[0] ?? '')

    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'img') return
      imageCount += 1
      const props = (node.properties ||= {})
      if (!('decoding' in props)) props.decoding = 'async'
      if (!('loading' in props) && imageCount > 1) props.loading = 'lazy'
      const src = typeof props.src === 'string' ? props.src : ''
      const needsWidth = !('width' in props)
      const needsHeight = !('height' in props)
      if (!src || (!needsWidth && !needsHeight)) return
      const setSize = (size: ImageSize | undefined) => {
        if (!size) return
        if (needsWidth) props.width = size.width
        if (needsHeight) props.height = size.height
      }
      const known = variantsOf(src)
      if (known) setSize(known)
      else if (filePath) dimensionTasks.push(imageSize(src, filePath).then(setSize))
    })

    await Promise.all(dimensionTasks)

    visit(tree, 'element', (node: Element, index, parent: Parent | undefined) => {
      if (node.tagName !== 'p') return
      if (!parent || typeof index !== 'number') return
      const childElements = node.children.filter((c): c is Element => c.type === 'element')
      const childText = node.children.filter((c): c is Text => c.type === 'text')
      const onlyImage = childElements.length === 1 && childElements[0].tagName === 'img'
      const noText = childText.every((t) => !t.value.trim())
      if (!onlyImage || !noText) return

      const img = childElements[0]
      const rawAlt = typeof img.properties?.alt === 'string' ? img.properties.alt.trim() : ''
      const altParts = rawAlt
        .split('|')
        .map((part) => part.trim())
        .filter(Boolean)
      const alt = altParts[0] || ''
      const options = altParts.slice(1)
      const wide = options.includes('wide')
      const captionOption = options
        .find((option) => option.startsWith('caption='))
        ?.slice('caption='.length)
        .trim()
      const title = typeof img.properties?.title === 'string' ? img.properties.title.trim() : ''
      const caption = options.includes('no-caption') ? '' : captionOption || title || alt
      img.properties ||= {}
      img.properties.alt = alt
      delete img.properties.title
      const figureChildren: Element[] = [img]
      if (caption) {
        figureChildren.push({
          type: 'element',
          tagName: 'figcaption',
          properties: {},
          children: [{ type: 'text', value: caption }],
        })
      }
      const figure: Element = {
        type: 'element',
        tagName: 'figure',
        properties: wide ? { className: ['img-wide'] } : {},
        children: figureChildren,
      }
      parent.children.splice(index, 1, figure)
      return index + 1
    })

    if (mode === 'feed') return
    // After the figures exist, so a `wide` figure gets the wider `sizes`.
    visit(tree, 'element', (node: Element, _index, parent: Parent | undefined) => {
      if (node.tagName !== 'img') return
      const entry = variantsOf(node.properties?.src)
      if (!entry) return
      const figure = parent as Element | undefined
      const wide =
        hasClass(node, 'img-wide') ||
        (figure?.type === 'element' && figure.tagName === 'figure' && hasClass(figure, 'img-wide'))
      addVariants(node, entry, wide)
    })
  }
}

export default rehypeImageFigures
