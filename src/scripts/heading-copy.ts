/**
 * Heading copy-link: click, Enter or Space on an article heading copies its
 * address:
 *
 * - the heading's `data-tooltip` (rendered by `markdown.css` as `::after`)
 *   reads "copied" for 2 s after a successful copy;
 * - a toast (`.heading-copy-toast`, rendered by `HeadingCopyToast.astro`)
 *   confirms it for 2 s, or says what to do instead when the copy failed —
 *   on narrow screens the tooltip is hidden and the toast is all there is;
 * - each heading carries `is-multiline` / `is-single-line`, recomputed by a
 *   ResizeObserver, so desktop CSS can put the feedback after the last word.
 *
 * Markup contract: `[data-heading-copy]` wraps every `<article>` of the page and carries the
 * localised labels in `data-label-copy-link`, `data-label-copied` and
 * `data-label-copy-failed`.
 */
import { copyText } from './clipboard.ts'
import { requireElements } from './dom.ts'
import { onMarkup, publicAddress } from './markup.ts'

const HEADINGS = 'h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]'
const TOAST_MS = 2000
const TOAST_FADE_MS = 200

let toastTimer: ReturnType<typeof setTimeout> | undefined
let toastFadeTimer: ReturnType<typeof setTimeout> | undefined

function hideToast(toast: HTMLElement) {
  toast.dataset.toastState = 'out'
  clearTimeout(toastFadeTimer)
  toastFadeTimer = setTimeout(() => {
    if (toast.dataset.toastState === 'out') toast.hidden = true
  }, TOAST_FADE_MS)
}

function showToast(message: string, kind: 'success' | 'error') {
  const toast = document.querySelector<HTMLElement>('[data-heading-copy-toast]')
  if (!toast) return
  const { text, success, error } = requireElements(toast, 'heading-copy', {
    text: '[data-toast-text]',
    success: '[data-toast-success]',
    error: '[data-toast-error]',
  })
  text.textContent = message
  success.hidden = kind !== 'success'
  error.hidden = kind !== 'error'
  clearTimeout(toastFadeTimer)
  if (toast.hidden) {
    toast.dataset.toastState = 'out'
    toast.hidden = false
    // Commit the enter-from state, or the fade does not run.
    void toast.offsetWidth
  }
  toast.dataset.toastState = 'in'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(hideToast, TOAST_MS, toast)
}

/** Single- or multi-line, measured on the heading's line boxes excluding the `#` anchor. */
function updateLineState(heading: HTMLElement) {
  const style = window.getComputedStyle(heading)
  const fontSize = Number.parseFloat(style.fontSize) || 16
  let lineHeight = Number.parseFloat(style.lineHeight)
  if (Number.isNaN(lineHeight)) lineHeight = fontSize * 1.35

  let isMulti = false
  if (heading.offsetHeight <= lineHeight * 1.4) {
    isMulti = false
  } else if (heading.offsetHeight > lineHeight * 1.7) {
    isMulti = true
  } else {
    try {
      const contentNodes = Array.from(heading.childNodes).filter(
        (node) => !(node instanceof Element && node.classList.contains('header-anchor')),
      )
      if (contentNodes.length > 0) {
        const range = document.createRange()
        range.setStartBefore(contentNodes[0])
        range.setEndAfter(contentNodes[contentNodes.length - 1])
        const tops = new Set<number>()
        for (const rect of range.getClientRects()) {
          if (rect.width > 2 && rect.height > 2) tops.add(Math.round(rect.top))
        }
        isMulti = tops.size > 1
      } else {
        isMulti = heading.offsetHeight > lineHeight * 1.45
      }
    } catch {
      isMulti = heading.offsetHeight > lineHeight * 1.45
    }
  }

  heading.classList.toggle('is-multiline', isMulti)
  heading.classList.toggle('is-single-line', !isMulti)
}

function init(content: HTMLElement) {
  const root = content.closest<HTMLElement>('[data-heading-copy]')!

  const labels = {
    link: root.dataset.labelCopyLink || 'link',
    hint: root.dataset.labelCopyHint || 'Press Enter to copy link',
    copied: root.dataset.labelCopied || 'copied',
    failed: root.dataset.labelCopyFailed || 'Could not copy',
  }
  const resetTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>()
  const headings = [...content.querySelectorAll<HTMLElement>(HEADINGS)]

  headings.forEach((heading) => {
    heading.dataset.tooltip = labels.link
    heading.tabIndex = 0
    heading.setAttribute('aria-description', labels.hint)
  })

  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) updateLineState(entry.target as HTMLElement)
  })
  headings.forEach((heading) => resizeObserver.observe(heading))

  async function copyHeadingLink(heading: HTMLElement) {
    const url = `${location.origin}${publicAddress(heading)}`
    if (!(await copyText(url))) {
      showToast(labels.failed, 'error')
      return
    }
    heading.dataset.tooltip = labels.copied
    showToast(labels.copied, 'success')
    clearTimeout(resetTimers.get(heading))
    resetTimers.set(
      heading,
      setTimeout(() => {
        heading.dataset.tooltip = labels.link
      }, TOAST_MS),
    )
  }

  content.addEventListener(
    'click',
    (event) => {
      const target = event.target as Element
      // The `#` anchor is a link of its own.
      if (target.closest('a.header-anchor')) return
      const heading = target.closest<HTMLElement>(HEADINGS)
      if (heading && content.contains(heading)) void copyHeadingLink(heading)
    },
    { passive: true },
  )
  content.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const heading = (event.target as Element).closest<HTMLElement>(HEADINGS)
    if (!heading || event.target !== heading) return
    event.preventDefault()
    void copyHeadingLink(heading)
  })
}

onMarkup((root) => {
  root.querySelectorAll<HTMLElement>('[data-heading-copy] article[data-hash-links]').forEach(init)
})
