/**
 * `<Tweet>`: a static card, with no widget script and so no third-party
 * request. Content carries X's own embed markup, wrapped in `<blockquote>`
 * or not:
 *
 *     <p>Text</p>&mdash; Name (@handle) <a href="…/status/1">Date</a>
 *
 * As X's widget does, the tweet's URL is the last status link, and the
 * "— Name (@handle) Date" byline becomes the card's author, handle and date.
 * `url`, `author`, `handle`, `avatar` and `date` attributes win. The card is
 * not one big `<a>` (a link inside the tweet would nest in it); the status
 * link is stretched over the card instead, and links in the text sit above it.
 */
import type { Element, ElementContent } from 'hast'
import type { MarkdownComponent } from '../component.ts'
import { toString } from 'hast-util-to-string'
import { attr, h, text } from '../hast.ts'

const STATUS_LINK_RE =
  /^https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/[^/]+\/status(?:es)?\/\d+/

function isStatusLink(node: ElementContent | undefined): node is Element {
  return (
    node?.type === 'element' &&
    node.tagName === 'a' &&
    STATUS_LINK_RE.test(String(node.properties?.href ?? ''))
  )
}

/** Drops `ref_src`/`ref_url` (embed tracking) from a status URL. */
function cleanStatusUrl(href: string): string {
  try {
    const url = new URL(href)
    url.searchParams.delete('ref_src')
    url.searchParams.delete('ref_url')
    return url.href
  } catch {
    return href
  }
}

function isBlankText(node: ElementContent | undefined): boolean {
  return node?.type === 'text' && !node.value.trim()
}

export const tweet: MarkdownComponent = {
  tag: 'tweet',
  render(node, { mode }) {
    const quote = node.children.find(
      (child): child is Element => child.type === 'element' && child.tagName === 'blockquote',
    )
    const body: ElementContent[] = [...(quote ? quote.children : node.children)]

    let url = attr(node, 'url')
    let author = attr(node, 'author')
    let handle = attr(node, 'handle')?.replace(/^@/, '')
    const authoredDate = attr(node, 'date')
    let dateLabel = authoredDate
    const avatar = attr(node, 'avatar')

    let statusIndex = -1
    for (let i = body.length - 1; i >= 0; i--) {
      if (isStatusLink(body[i])) {
        statusIndex = i
        break
      }
    }
    if (statusIndex !== -1) {
      const link = body[statusIndex] as Element
      url ??= cleanStatusUrl(String(link.properties?.href))
      dateLabel ??= toString(link).trim() || undefined
      let removeFrom = statusIndex
      const before = body[statusIndex - 1]
      if (before?.type === 'text') {
        // "— Name (@handle) ": the handle at the end, the name after the dash.
        const value = before.value.trimEnd()
        const at = value.match(/\(@(\w+)\)$/)
        const dash = at
          ? Math.max(...['—', '–', '-'].map((d) => value.lastIndexOf(d, at.index)))
          : -1
        if (at && dash !== -1) {
          author ??= value.slice(dash + 1, at.index).trim() || undefined
          handle ??= at[1]
          const rest = value.slice(0, dash)
          if (rest.trim()) body[statusIndex - 1] = text(rest)
          else removeFrom -= 1
        }
      }
      body.splice(removeFrom, statusIndex - removeFrom + 1)
    }
    while (isBlankText(body[body.length - 1])) body.pop()
    while (isBlankText(body[0])) body.shift()

    if (mode === 'feed') {
      const by = [author, handle ? `(@${handle})` : ''].filter(Boolean).join(' ')
      const byline: ElementContent[] = by ? [text(`— ${by} `)] : []
      if (url) byline.push(h('a', { href: url }, [text(dateLabel || url)]))
      else if (dateLabel) byline.push(text(dateLabel))
      return h('blockquote', {}, [...body, ...(byline.length ? [h('p', {}, byline)] : [])])
    }

    const head: ElementContent[] = []
    if (avatar)
      head.push(
        h('img', {
          className: ['tweet-avatar'],
          src: avatar,
          alt: '',
          loading: 'lazy',
          decoding: 'async',
        }),
      )
    const meta: ElementContent[] = []
    if (author) meta.push(h('div', { className: ['tweet-author'] }, [text(author)]))
    if (handle) meta.push(h('div', { className: ['tweet-handle'] }, [text(`@${handle}`)]))
    head.push(h('div', { className: ['tweet-meta'] }, meta))
    head.push(h('span', { className: ['tweet-icon', 'i-simple-icons-x'], 'aria-hidden': 'true' }))

    const children: ElementContent[] = [
      h('div', { className: ['tweet-head'] }, head),
      h('div', { className: ['tweet-body'] }, body),
    ]
    const label = dateLabel ?? (url ? 'View on X' : undefined)
    const date: ElementContent[] = label
      ? [authoredDate ? h('time', { dateTime: authoredDate }, [text(label)]) : text(label)]
      : []
    if (url)
      children.push(
        h(
          'a',
          {
            className: ['tweet-date', 'tweet-link'],
            href: url,
            target: '_blank',
            rel: ['noopener', 'noreferrer'],
          },
          date,
        ),
      )
    else if (date.length) children.push(h('span', { className: ['tweet-date'] }, date))
    return h('div', { className: ['tweet-card'] }, children)
  },
}
