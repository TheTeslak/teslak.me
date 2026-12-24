/**
 * Clickable ASCII art (`::: ascii <preset>` in content, markup from
 * src/utils/remark-ascii.ts). Click, Enter or Space copies the art and throws
 * a short-lived label ("copied!") up from the pointer.
 *
 * The art is server-rendered, so this module only adds behaviour: nothing is
 * lost when it does not run.
 */

import { copyText } from './clipboard.ts'

const FLASH_MS = 180
const SPARK_MS = 2000
const SPARK_MS_REDUCED = 1400
const MAX_SPARKS = 5
/** A pointer that travelled further than this was a text selection, not a tap. */
const DRAG_SLOP = 6

const reducedMotion =
  typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined

/** Copying should not carry the blank lines a `<pre>` may have collected. */
function trimBlankEdges(text: string): string {
  const lines = text.split('\n')
  while (lines.length && lines[0].trim() === '') lines.shift()
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop()
  return lines.join('\n')
}

class AsciiArt extends HTMLElement {
  private sparks = new Set<{ el: HTMLElement; timer: ReturnType<typeof setTimeout> }>()
  private flashTimer?: ReturnType<typeof setTimeout>
  private pointerStart = { x: 0, y: 0 }
  private listeners?: AbortController
  /**
   * Instance state, not a `data-` attribute: an attribute survives the element
   * being detached, while `disconnectedCallback` below tears everything down.
   * The pair has to be symmetric, or an element that is ever re-connected
   * comes back permanently inert.
   */
  private bound = false

  connectedCallback() {
    if (this.bound) return
    this.bound = true

    const listeners = new AbortController()
    this.listeners = listeners
    const { signal } = listeners
    this.addEventListener(
      'pointerdown',
      (e) => {
        this.pointerStart = { x: e.clientX, y: e.clientY }
      },
      { signal },
    )
    this.addEventListener('click', (e) => this.onClick(e), { signal })
    this.addEventListener('keydown', (e) => this.onKeydown(e), { signal })
  }

  disconnectedCallback() {
    this.bound = false
    this.listeners?.abort()
    if (this.flashTimer) clearTimeout(this.flashTimer)
    for (const spark of this.sparks) {
      clearTimeout(spark.timer)
      spark.el.remove()
    }
    this.sparks.clear()
  }

  private onClick(event: MouseEvent) {
    let coords: { x: number; y: number } | undefined
    // A keyboard-driven click reports 0/0; a real pointer gives the spark a
    // place to appear.
    if (event.clientX !== 0 || event.clientY !== 0) {
      if (
        Math.abs(event.clientX - this.pointerStart.x) > DRAG_SLOP ||
        Math.abs(event.clientY - this.pointerStart.y) > DRAG_SLOP
      )
        return
      const rect = this.getBoundingClientRect()
      coords = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }
    void this.copy(coords)
  }

  private onKeydown(event: KeyboardEvent) {
    if (event.repeat) return
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    void this.copy()
  }

  private async copy(coords?: { x: number; y: number }) {
    const art = trimBlankEdges(this.querySelector('pre')?.textContent || '')
    if (!art) return

    const copied = await copyText(art)

    this.flash()
    this.spark(copied, coords)
  }

  private flash() {
    this.classList.add('is-flashing')
    if (this.flashTimer) clearTimeout(this.flashTimer)
    this.flashTimer = setTimeout(() => this.classList.remove('is-flashing'), FLASH_MS)
  }

  private spark(copied: boolean, coords?: { x: number; y: number }) {
    const reduced = !!reducedMotion?.matches
    const label = copied ? this.dataset.asciiCopied || 'copied!' : '✕'

    while (this.sparks.size >= MAX_SPARKS) {
      const oldest = this.sparks.values().next().value
      if (!oldest) break
      clearTimeout(oldest.timer)
      oldest.el.remove()
      this.sparks.delete(oldest)
    }

    const rect = this.getBoundingClientRect()
    const el = document.createElement('span')
    el.className = `ascii-float-text${reduced ? ' is-reduced' : ''}${copied ? '' : ' is-error'}`
    el.style.left = `${coords ? coords.x : rect.width / 2}px`
    el.style.top = `${coords ? coords.y : rect.height / 2}px`
    el.textContent = label
    this.append(el)

    const status = this.querySelector<HTMLElement>('[data-ascii-status]')
    if (status) status.textContent = label

    const entry = {
      el,
      timer: setTimeout(
        () => {
          el.remove()
          this.sparks.delete(entry)
          if (status && !this.sparks.size) status.textContent = ''
        },
        reduced ? SPARK_MS_REDUCED : SPARK_MS,
      ),
    }
    this.sparks.add(entry)
  }
}

if (!customElements.get('ascii-art')) customElements.define('ascii-art', AsciiArt)
