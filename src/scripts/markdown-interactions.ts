// Client-side interactions for markdown-rendered components: text-copy
// buttons, lazy YouTube embeds, sources back-references and animated spoilers
// (WAAPI height animation). Glossary lives in glossary.ts.
import { copyText } from './clipboard.ts'
import { prefersReducedMotion, scrollBehavior } from './dom.ts'
import { onMarkup } from './markup.ts'

import './content-components.ts'

/**
 * Copies `data-value` or else the wrapper's trimmed text, sliced by
 * `data-slice`. The check shows for 1.5 s.
 */
function setupTextCopy(root: HTMLElement) {
  const btn = root.querySelector<HTMLButtonElement>(':scope > .text-copy-button')
  if (!btn) return
  let timer: ReturnType<typeof setTimeout> | undefined
  btn.addEventListener('click', async () => {
    const [start = 0, end] = (root.dataset.slice ?? '').split(',').filter(Boolean).map(Number)
    const value = root.dataset.value ?? (root.textContent || '').trim().slice(start, end)
    if (!(await copyText(value))) return
    root.classList.add('is-copied')
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => root.classList.remove('is-copied'), 1500)
  })
}

/** Swaps the poster for the player on click. */
function setupYouTubeEmbed(wrap: HTMLElement) {
  const trigger = wrap.querySelector<HTMLButtonElement>('[data-youtube-trigger]')
  if (!trigger) return
  trigger.addEventListener('click', () => {
    const src = wrap.dataset.src
    if (!src) return
    const iframe = document.createElement('iframe')
    iframe.src = `${src}&autoplay=1`
    iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
    iframe.referrerPolicy = 'strict-origin-when-cross-origin'
    iframe.setAttribute(
      'sandbox',
      'allow-same-origin allow-scripts allow-popups allow-presentation',
    )
    iframe.allowFullscreen = true
    iframe.title = wrap.dataset.title || 'YouTube video player'
    wrap.innerHTML = ''
    wrap.appendChild(iframe)
    // The trigger that had focus is gone; keep the keyboard user on the player.
    iframe.focus()
  })
}

const BACKREF_SCROLL_OFFSET = 80

/**
 * One delegated listener instead of binding every `↑`: the class exists only
 * inside the sources block and the module runs once per page.
 */
function setupSourceBackrefs() {
  document.addEventListener(
    'click',
    (e) => {
      const backref = (e.target as HTMLElement | null)?.closest('a.source-backref')
      if (!backref) return

      const targetId = backref.getAttribute('href')?.slice(1)
      const target = targetId && document.getElementById(targetId)
      if (!target) return

      e.preventDefault()
      window.scrollTo({
        top: target.getBoundingClientRect().top + window.scrollY - BACKREF_SCROLL_OFFSET,
        behavior: scrollBehavior(),
      })

      target.classList.remove('source-highlight', 'source-highlight-fade')
      target.classList.add('source-highlight')
      requestAnimationFrame(() => {
        setTimeout(() => {
          target.classList.add('source-highlight-fade')
          target.addEventListener(
            'transitionend',
            () => target.classList.remove('source-highlight', 'source-highlight-fade'),
            { once: true },
          )
        }, 300)
      })
    },
    { passive: false },
  )
}

/** Animates the height of the opening and closing content. */
function setupSpoiler(details: HTMLDetailsElement) {
  const summary = details.querySelector<HTMLElement>('summary')
  const body = details.querySelector<HTMLElement>('.spoiler-content')
  if (!summary || !body) return

  let running: Animation | null = null

  summary.addEventListener('click', (e) => {
    e.preventDefault()

    if (running) {
      running.cancel()
      running = null
    }

    const isOpen = details.hasAttribute('open')

    if (prefersReducedMotion()) {
      details.toggleAttribute('open', !isOpen)
      return
    }

    if (!isOpen) {
      details.setAttribute('open', '')
      const h = body.scrollHeight
      running = body.animate(
        [
          { height: '0px', opacity: 0 },
          { height: `${h}px`, opacity: 1 },
        ],
        { duration: 280, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      )
      running.onfinish = () => {
        running = null
      }
    } else {
      const h = body.scrollHeight
      running = body.animate(
        [
          { height: `${h}px`, opacity: 1 },
          { height: '0px', opacity: 0 },
        ],
        { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
      )
      running.onfinish = () => {
        details.removeAttribute('open')
        running!.cancel()
        running = null
      }
    }
  })
}

onMarkup((root) => {
  root.querySelectorAll<HTMLElement>('[data-text-copy]').forEach(setupTextCopy)
  root.querySelectorAll<HTMLElement>('[data-youtube-embed]').forEach(setupYouTubeEmbed)
  root.querySelectorAll<HTMLDetailsElement>('details.spoiler').forEach(setupSpoiler)
})
setupSourceBackrefs()
