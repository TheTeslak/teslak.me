/**
 * `<PhotoShowcase mode="slide|grid" ids="a,b" :limit="n" view="cover|contain" />`:
 * the listed catalog photos in that order (an unknown id fails the build,
 * naming it), else the first `limit`, else all; as a carousel or a grid. The
 * markup is the /photos grid's (photo-markup.ts), so the viewer opens from it
 * as from the gallery. Feeds get the thumbnails as plain images with absolute
 * URLs.
 */
import type { LibraryPhoto } from '../../utils/photos.ts'
import type { MarkdownComponent } from '../component.ts'
import { renderPhotoFeedList, renderPhotoGrid, renderPhotoSlide } from '../../utils/photo-markup.ts'
import { attr, listAttr } from '../hast.ts'

export const photoShowcase: MarkdownComponent = {
  tag: 'photoshowcase',
  render(node, { mode, locale, photos: getLibrary }) {
    const library = getLibrary()
    const ids = listAttr(node, 'ids')
    let photos: LibraryPhoto[]
    if (ids.length) {
      const missing = ids.filter((id) => !library.some((photo) => photo.id === id))
      if (missing.length)
        throw new Error(`[PhotoShowcase] Missing photo ids: ${missing.join(', ')}`)
      photos = ids.map((id) => library.find((photo) => photo.id === id)!)
    } else {
      const limit = Number(attr(node, 'limit'))
      photos = limit > 0 ? library.slice(0, limit) : [...library]
    }
    if (mode === 'feed') return renderPhotoFeedList(photos)
    if (attr(node, 'mode') === 'slide') return renderPhotoSlide(photos)
    const view = attr(node, 'view') === 'contain' ? 'contain' : 'cover'
    return renderPhotoGrid(photos, locale, { view })
  },
}
