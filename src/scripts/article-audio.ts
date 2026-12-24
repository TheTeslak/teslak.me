/**
 * `<article-audio-player>`: the article's audio player — controls, keyboard shortcuts, saved
 * position, the sticky bar once it scrolls out of view, and the media session.
 * Also the badge in the meta line that opens it.
 */
import { requireElements } from './dom.ts'

/** The player's markup (ArticleAudio.astro), found once when it connects. */
function findParts(root: HTMLElement) {
  return requireElements(root, 'audio', {
    audio: ['audio', HTMLAudioElement],
    play: ['[data-audio-play]', HTMLButtonElement],
    playIcon: '[data-audio-play-icon]',
    spinner: '[data-audio-spinner]',
    back: ['[data-audio-back]', HTMLButtonElement],
    forward: ['[data-audio-forward]', HTMLButtonElement],
    speed: ['[data-audio-speed]', HTMLButtonElement],
    progress: ['[data-audio-progress]', HTMLInputElement],
    close: ['[data-audio-close]', HTMLButtonElement],
    current: '[data-audio-current]',
    duration: '[data-audio-duration]',
    total: '[data-audio-total]',
    controls: '[data-audio-controls]',
    timeline: '[data-audio-timeline]',
    meta: '[data-audio-meta]',
  })
}

class ArticleAudioPlayer extends HTMLElement {
  private audio!: HTMLAudioElement
  private parts!: ReturnType<typeof findParts>
  private interacted = false
  private waiting = false
  private observer?: IntersectionObserver
  /** Holds the player's place in the flow while it is the sticky bar. */
  private sentinel?: HTMLElement
  /** The player's original bottom edge, which decides when it turns sticky. */
  private marker?: HTMLElement
  private rates = [1, 1.25, 1.5, 2]
  private rateIndex = 0
  private lastSaved = 0
  private stickyClosed = false
  /** The inline player has scrolled out above the viewport. */
  private scrolledPast = false
  private stickyTimer?: ReturnType<typeof setTimeout>
  private stickyTransition?: AbortController
  /** Which half of `.article-audio-main` is shown (or is entering). */
  private timelineShown?: boolean
  private swapTimer?: ReturnType<typeof setTimeout>
  /** Every listener connectedCallback adds; aborted when the element leaves. */
  private listeners?: AbortController
  /**
   * Instance state, not a `data-` attribute. An attribute survives the element
   * being detached, so with the teardown below a re-connected player would
   * skip its own setup and come back without an observer or a sentinel.
   */
  private bound = false

  connectedCallback() {
    if (this.bound) return
    this.bound = true
    const listeners = new AbortController()
    this.listeners = listeners
    const { signal } = listeners
    this.parts = findParts(this)
    this.audio = this.parts.audio
    const { play, back, forward, speed, progress, close } = this.parts

    play.addEventListener(
      'click',
      () => (this.audio.paused ? void this.start() : this.audio.pause()),
      { signal },
    )
    back.addEventListener('click', () => this.seek(this.audio.currentTime - 15), { signal })
    forward.addEventListener('click', () => this.seek(this.audio.currentTime + 15), { signal })
    speed.addEventListener(
      'click',
      () => {
        this.rateIndex = (this.rateIndex + 1) % this.rates.length
        this.audio.playbackRate = this.rates[this.rateIndex]
        speed.textContent = `${this.rates[this.rateIndex]}x`
      },
      { signal },
    )
    progress.addEventListener('input', () => this.seek(Number(progress.value)), { signal })
    close.addEventListener('click', () => this.closeSticky(), { signal })
    this.addEventListener('keydown', (event) => this.handleKeydown(event), { signal })
    this.audio.addEventListener(
      'loadedmetadata',
      () => {
        this.restore()
        this.update()
      },
      { signal },
    )
    this.audio.addEventListener(
      'timeupdate',
      () => {
        this.update()
        this.save()
      },
      { signal },
    )
    this.audio.addEventListener(
      'play',
      () => {
        // Playback from anywhere (the media session included) counts as interaction, so the sticky bar may follow.
        this.interacted = true
        this.waiting = false
        this.syncState()
        this.refreshSticky()
      },
      { signal },
    )
    this.audio.addEventListener('pause', () => this.syncState(), { signal })
    this.audio.addEventListener(
      'waiting',
      () => {
        this.waiting = true
        this.syncState()
      },
      { signal },
    )
    this.audio.addEventListener(
      'canplay',
      () => {
        this.waiting = false
        this.syncState()
      },
      { signal },
    )
    this.audio.addEventListener(
      'ended',
      () => {
        this.audio.currentTime = 0
        this.interacted = false
        this.waiting = false
        this.stickyClosed = false
        try {
          localStorage.removeItem(this.dataset.storageKey || '')
        } catch {}
        this.update()
        this.syncState()
        // `interacted` is false again, and the sticky bar is derived from it,
        // so the bar leaves.
        this.refreshSticky()
      },
      { signal },
    )
    this.audio.addEventListener('error', () => this.fail(), { signal })
    this.sentinel = document.createElement('span')
    this.sentinel.setAttribute('aria-hidden', 'true')
    this.sentinel.style.cssText = 'display:block;height:0;pointer-events:none'
    this.before(this.sentinel)
    this.marker = document.createElement('span')
    this.marker.setAttribute('aria-hidden', 'true')
    this.marker.style.cssText = 'display:block;height:0;pointer-events:none'
    this.after(this.marker)
    // Sticky once the inline player has scrolled out above the
    // viewport (its bottom edge ≤ 0), and a closed bar may come back after
    // the player has been in view again.
    this.observer = new IntersectionObserver(([entry]) => {
      this.scrolledPast = !entry.isIntersecting && entry.boundingClientRect.top <= 0
      if (!this.scrolledPast) this.stickyClosed = false
      this.refreshSticky()
    })
    this.observer.observe(this.marker)
    this.updateMediaSession()
    // `preload="metadata"` starts loading while the HTML is parsed, before this
    // module runs: a cached or failed file has already fired `loadedmetadata`
    // or `error`, and those listeners above would never hear it.
    if (this.audio.error) this.fail()
    else if (this.audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
      this.restore()
      this.update()
    }
  }

  disconnectedCallback() {
    this.bound = false
    this.listeners?.abort()
    this.listeners = undefined
    this.observer?.disconnect()
    this.observer = undefined
    this.sentinel?.remove()
    this.sentinel = undefined
    this.marker?.remove()
    this.marker = undefined
    this.audio?.pause()
    this.stickyTransition?.abort()
    clearTimeout(this.stickyTimer)
    clearTimeout(this.swapTimer)
    this.timelineShown = undefined
    this.querySelectorAll('.is-fade-from').forEach((el) => el.classList.remove('is-fade-from'))
    if ('mediaSession' in navigator) {
      for (const action of [
        'play',
        'pause',
        'seekbackward',
        'seekforward',
        'seekto',
      ] as MediaSessionAction[]) {
        try {
          navigator.mediaSession.setActionHandler(action, null)
        } catch {}
      }
    }
  }

  /**
   * Sticky bar visibility, re-evaluated whenever one of its inputs changes
   * rather than only when the observer fires. Modals hide the bar through
   * CSS; after an error the player is gone (see `fail`).
   */
  private refreshSticky() {
    this.setSticky(this.scrolledPast && this.interacted && !this.stickyClosed)
  }

  /**
   * On error a bare `<p class="article-audio-error">` replaces the player:
   * no group role, no tab stop, no controls. The swap runs `disconnectedCallback`, which aborts every listener,
   * the observer, the sticky state and the media-session handlers.
   */
  private fail() {
    const message = this.querySelector<HTMLElement>('[data-audio-error]')
    if (!message) return
    message.hidden = false
    message.removeAttribute('data-audio-error')
    this.replaceWith(message)
  }

  private async start() {
    this.interacted = true
    this.waiting = true
    this.syncState()
    try {
      await this.audio.play()
    } catch {
      this.waiting = false
      this.syncState()
    }
  }

  private seek(value: number) {
    this.interacted = true
    const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : value
    this.audio.currentTime = Math.max(0, Math.min(duration, value))
    this.update()
    this.refreshSticky()
  }

  private closeSticky() {
    this.stickyClosed = true
    this.setSticky(false)
  }

  /**
   * The `article-audio-sticky` transition on the player itself: enter
   * from `is-sticky-from` (above the viewport, transparent), leave back to
   * it, then drop the sticky class. The sentinel reserves the player's height
   * in the flow meanwhile; the timer covers transitions that never run
   * (reduced motion).
   */
  private setSticky(sticky: boolean) {
    const isSticky = this.classList.contains('article-audio-sticky')
    const leaving = isSticky && this.classList.contains('is-sticky-from')
    if (sticky === isSticky && !leaving) return
    if (!sticky && (!isSticky || leaving)) return

    this.stickyTransition?.abort()
    clearTimeout(this.stickyTimer)
    const transition = new AbortController()
    this.stickyTransition = transition
    const settle = () => {
      transition.abort()
      clearTimeout(this.stickyTimer)
      this.classList.remove('is-sticky-animating')
      if (!sticky) {
        this.classList.remove('article-audio-sticky', 'is-sticky-from')
        if (this.sentinel) this.sentinel.style.height = '0'
      }
    }

    if (sticky) {
      if (!isSticky) {
        if (this.sentinel) this.sentinel.style.height = `${this.offsetHeight}px`
        this.classList.add('article-audio-sticky', 'is-sticky-from')
        // Commit the enter-from state before animating out of it.
        void this.offsetWidth
      }
      this.classList.add('is-sticky-animating')
      this.classList.remove('is-sticky-from')
    } else {
      this.classList.add('is-sticky-animating', 'is-sticky-from')
    }

    // Child controls transition too and their events bubble; only the
    // host's own transform ends the move.
    this.addEventListener(
      'transitionend',
      (event) => {
        if (event.target === this && event.propertyName === 'transform') settle()
      },
      { signal: transition.signal },
    )
    this.stickyTimer = setTimeout(settle, 400)
  }

  private handleKeydown(event: KeyboardEvent) {
    const target = event.target
    const interactive =
      target instanceof HTMLElement &&
      !!target.closest('a, button, input, textarea, select, [contenteditable="true"]')
    // Controls that own the arrow keys themselves. Without this exemption an
    // arrow press with the scrubber focused would replace the slider's own
    // stepping with a ±15 s seek, breaking the control's ARIA contract. The
    // shortcut still works from the group root, the play button and every
    // other child, which is everywhere it is useful.
    const ownsArrows =
      target instanceof HTMLElement &&
      !!target.closest('input[type="range"], select, textarea, [contenteditable="true"]')

    if (interactive && (event.key === ' ' || event.key === 'Enter')) return
    if (ownsArrows && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      if (this.audio.paused) void this.start()
      else this.audio.pause()
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      this.seek(this.audio.currentTime - 15)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      this.seek(this.audio.currentTime + 15)
    }
  }

  private update() {
    const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : 0
    const { progress, current, duration: durationEl, total, controls } = this.parts
    progress.max = String(duration)
    progress.value = String(this.audio.currentTime)
    // WebKit cannot style the filled part of a range track, so the fill is a
    // gradient sized by this variable.
    const percent = duration
      ? Math.min(100, Math.max(0, (this.audio.currentTime / duration) * 100))
      : 0
    progress.style.setProperty('--article-audio-progress', `${percent}%`)
    current.textContent = this.format(this.audio.currentTime)
    // Displayed duration: the frontmatter value, else the file's.
    if (duration && !durationEl.textContent?.trim()) {
      durationEl.textContent = this.format(duration)
      durationEl.hidden = false
    }
    total.hidden = !duration
    if (duration) total.textContent = ` / ${this.format(duration)}`
    // The title gives way to the scrubber, and the
    // seek/speed controls appear, once the reader has engaged.
    const active = this.interacted || this.audio.currentTime > 0 || !this.audio.paused
    this.swapMain(active)
    controls.classList.toggle('is-visible', active)
    this.updateMediaSessionState()
  }

  /**
   * Out-in fade between the title and the timeline. The rendered state
   * (title shown) is the starting point and is never animated; every change
   * fades the shown half out (180 ms), then fades the other in. Reduced
   * motion swaps at once.
   */
  private swapMain(timeline: boolean) {
    const { timeline: timelineEl, meta: metaEl } = this.parts
    this.timelineShown ??= !timelineEl.hidden
    if (this.timelineShown === timeline) return
    this.timelineShown = timeline
    const [incoming, outgoing] = timeline ? [timelineEl, metaEl] : [metaEl, timelineEl]
    clearTimeout(this.swapTimer)
    const enter = () => {
      outgoing.hidden = true
      outgoing.classList.remove('is-fade-from')
      incoming.classList.add('is-fade-from')
      incoming.hidden = false
      void incoming.offsetWidth
      incoming.classList.remove('is-fade-from')
    }
    if (outgoing.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      enter()
      return
    }
    incoming.hidden = true
    outgoing.classList.add('is-fade-from')
    this.swapTimer = setTimeout(enter, 180)
  }

  private syncState() {
    // Play/pause also decides whether the timeline replaces the title.
    this.update()
    const { playIcon: icon, spinner, play: button } = this.parts
    spinner.hidden = !this.waiting
    icon.hidden = this.waiting
    icon.className = this.audio.paused ? 'i-ri-play-fill' : 'i-ri-pause-fill'
    const label = this.audio.paused ? this.dataset.playLabel : this.dataset.pauseLabel
    button.setAttribute('aria-label', label || '')
    this.updateMediaSessionState()
  }

  /**
   * Resuming a saved position is not interaction (`interacted` stays as it
   * is): the timeline shows because the time is past zero, but nothing is
   * re-saved and no sticky bar appears until the reader acts. Unknown
   * durations do not block the restore.
   */
  private restore() {
    try {
      const saved = Number.parseFloat(localStorage.getItem(this.dataset.storageKey || '') || '')
      const duration = this.audio.duration
      if (
        Number.isFinite(saved) &&
        saved > 1 &&
        (!Number.isFinite(duration) || !duration || saved < duration - 3)
      )
        this.audio.currentTime = saved
    } catch {}
  }

  private save() {
    if (!this.interacted || Date.now() - this.lastSaved < 2000) return
    this.lastSaved = Date.now()
    try {
      localStorage.setItem(this.dataset.storageKey || '', this.audio.currentTime.toFixed(1))
    } catch {}
  }

  private format(value: number) {
    const seconds = Math.max(0, Math.floor(value || 0))
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const tail = String(seconds % 60).padStart(2, '0')
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${tail}` : `${minutes}:${tail}`
  }

  private updateMediaSession() {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: this.dataset.title,
      artist: this.dataset.artist,
      artwork: [{ src: this.dataset.image || '/avatar.avif' }],
    })
    navigator.mediaSession.setActionHandler('play', () => void this.start())
    navigator.mediaSession.setActionHandler('pause', () => this.audio.pause())
    navigator.mediaSession.setActionHandler('seekbackward', (details) =>
      this.seek(this.audio.currentTime - (details.seekOffset || 15)),
    )
    navigator.mediaSession.setActionHandler('seekforward', (details) =>
      this.seek(this.audio.currentTime + (details.seekOffset || 15)),
    )
    try {
      navigator.mediaSession.setActionHandler(
        'seekto',
        (details) => details.seekTime != null && this.seek(details.seekTime),
      )
    } catch {}
    this.updateMediaSessionState()
  }

  private updateMediaSessionState() {
    if (!('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.playbackState = this.audio.paused ? 'paused' : 'playing'
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        navigator.mediaSession.setPositionState({
          duration: this.audio.duration,
          playbackRate: this.audio.playbackRate || 1,
          position: Math.min(this.audio.currentTime, this.audio.duration),
        })
      }
    } catch {}
  }
}

if (!customElements.get('article-audio-player'))
  customElements.define('article-audio-player', ArticleAudioPlayer)

/** The badge gives way to the player, which takes the focus the badge loses. */
function initBadge(badge: HTMLAnchorElement) {
  const invite = badge.closest<HTMLElement>('[data-audio-invite]')
  const reveal = document.getElementById('article-audio')
  if (!invite || !reveal) throw new Error('[audio] the badge has no player to open')
  badge.addEventListener('click', (event) => {
    // A modified click still opens the file in a new tab, as on any link.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    badge.setAttribute('aria-expanded', 'true')
    reveal.inert = false
    reveal.classList.add('is-open')
    // The play button is gone if the file failed to load; the message is there instead.
    const target = reveal.querySelector<HTMLElement>('[data-audio-play]') ?? reveal
    target.focus({ preventScroll: true })
    invite.classList.add('is-leaving')
    invite.inert = true
  })
}
document.querySelectorAll<HTMLAnchorElement>('[data-audio-open]').forEach(initBadge)
