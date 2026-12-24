/**
 * Server-side markup for photo collections: the `/photos` grid
 * (`PhotoGrid.astro`) and `<PhotoShowcase>` in content (`case
 * 'photoshowcase'` in rehype-components.ts) are one producer, so the viewer
 * controller (`src/scripts/photo-triggers.ts`) and the thumb-bounds lookup
 * (`.photos img[data-photo-index]`) can rely on a single structure.
 *
 * Grid cells switch between `object-fit` view modes (cover, contain) rather
 * than a scale transform.
 *
 * Plain Node (relative `.ts` imports): the Markdown pipeline runs under
 * `scripts/rss.ts` and `tests/unit/markdown.test.ts` too. The utility classes
 * below reach UnoCSS through `content.inline` in uno.config.ts.
 */
import type { Element, ElementContent, Properties } from 'hast'
import type { SupportedLocale } from '../locales/config.ts'
import type { LibraryPhoto } from './photos.ts'
import { blurhashToGradientCssObject } from '@unpic/placeholder'
import { translate } from '../locales/messages.ts'
import { siteOrigin } from './site.ts'

export type PhotoView = 'cover' | 'contain'

function h(tagName: string, properties: Properties = {}, children: ElementContent[] = []): Element {
  return { type: 'element', tagName, properties, children }
}

const text = (value: string): ElementContent => ({ type: 'text', value })

/** The caption, else the photo's name. */
function photoLabel(photo: LibraryPhoto) {
  return photo.text || photo.name || 'View photo'
}

function photoImage(photo: LibraryPhoto, index: number, extra: Properties = {}) {
  return h('img', {
    src: photo.thumbnailUrl,
    alt: photo.text ?? '',
    width: photo.width,
    height: photo.height,
    ...extra,
    'data-photo-index': index,
    'data-photo-id': photo.id,
    'data-photo-full': photo.url,
    loading: index < 4 ? 'eager' : 'lazy',
    fetchpriority: index === 0 ? 'high' : 'auto',
    decoding: 'async',
  })
}

const triggerClasses = [
  'photo-hover',
  'p-0',
  'border-0',
  'cursor-pointer',
  'outline-none',
  'focus-visible:ring-2',
  'focus-visible:ring-current',
  'rounded-sm',
]

export interface PhotoGridOptions {
  view?: PhotoView
  /** The `/photos` gallery: its view follows the reader's toggle. */
  gallery?: boolean
}

export function renderPhotoGrid(
  photos: LibraryPhoto[],
  locale: SupportedLocale,
  { view = 'cover', gallery = false }: PhotoGridOptions = {},
): Element {
  const loadError = translate(locale, 'image-load-error')
  return h(
    'div',
    {
      className: [
        'photos',
        'photo-grid',
        'grid',
        'grid-cols-1',
        'md:grid-cols-2',
        'lg:grid-cols-3',
        'xl:grid-cols-4',
        'gap-4',
        'max-w-500',
        'mx-auto',
      ],
      'data-photo-collection': 'grid',
      'data-photo-view-mode': view,
      ...(gallery ? { 'data-photo-gallery': '' } : {}),
      'data-label-error': loadError,
    },
    photos.map((photo, index) =>
      h('div', photo.lang ? { lang: photo.lang } : {}, [
        h(
          'button',
          {
            type: 'button',
            'aria-haspopup': 'dialog',
            'aria-label': photoLabel(photo),
            'data-label': photoLabel(photo),
            className: [
              ...triggerClasses,
              'photo-cell',
              'relative',
              'w-full',
              'overflow-hidden',
              'flex',
              'items-center',
              'justify-center',
              'bg-hex-8881',
              'select-none',
            ],
          },
          [
            ...(photo.blurhash
              ? [
                  h('span', {
                    className: ['photo-blurhash'],
                    'aria-hidden': 'true',
                    // Decoded at build time (@unpic/placeholder: radial
                    // gradients, no client decoder).
                    style: `background-image:${blurhashToGradientCssObject(photo.blurhash).backgroundImage}`,
                  }),
                ]
              : []),
            h('span', { className: ['photo-error'] }, [text(loadError)]),
            photoImage(photo, index, { style: `--photo-ratio: ${photo.width} / ${photo.height}` }),
          ],
        ),
      ]),
    ),
  )
}

export function renderPhotoSlide(photos: LibraryPhoto[]): Element {
  return h(
    'div',
    {
      className: ['photos', 'photo-slide', 'flex', 'gap-4', 'pt3', 'pb1', 'w-screen', 'of-x-auto'],
      style:
        'margin-left: calc(var(--prose-margin) * -1); padding-left: var(--prose-margin); padding-right: var(--prose-margin);',
      'data-photo-collection': 'slide',
    },
    photos.map((photo, index) =>
      h('div', photo.lang ? { lang: photo.lang } : {}, [
        h(
          'button',
          {
            type: 'button',
            'aria-haspopup': 'dialog',
            'aria-label': photoLabel(photo),
            className: [...triggerClasses, 'block', 'bg-transparent'],
          },
          [
            photoImage(photo, index, {
              className: ['photo-slide-image', 'w-full', 'aspect-square', 'object-cover'],
            }),
          ],
        ),
        ...(photo.text
          ? [h('div', { className: ['text-sm', 'op75', 'mt2'] }, [text(photo.text)])]
          : []),
      ]),
    ),
  )
}

/** Feeds: no viewer, no scripts — the thumbnails as plain images, absolute URLs. */
export function renderPhotoFeedList(photos: LibraryPhoto[]): Element {
  return h(
    'div',
    {},
    photos.map((photo) =>
      h('img', {
        src: new URL(photo.thumbnailUrl, siteOrigin).href,
        alt: photo.text ?? '',
      }),
    ),
  )
}
