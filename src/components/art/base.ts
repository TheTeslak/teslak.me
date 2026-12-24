/**
 * The shared custom element behind every background art engine: when to
 * animate (motion policy), when to redraw (resize policy) and teardown. The
 * engines only say how to draw.
 *
 * - **Motion policy.** Animate only while motion is allowed, the tab is
 *   visible, no modal is open (`modal:change` / `html[data-modal-open]`) and
 *   the engine has not finished. Under reduced motion one static frame is
 *   drawn (never a blank canvas), and again whenever the preference flips to
 *   `reduce`.
 * - **Resize policy.** Resizes are coalesced into one animation frame and
 *   skipped when width, height and pixel density are unchanged; a
 *   `(resolution: Xdppx)` query is re-armed on every change so moving the
 *   window between monitors redraws.
 * - DPR is capped at 2 and time steps are normalised to 60 fps with the frame
 *   delta capped at 50 ms (`frameFactor`), so a background tab does not make
 *   the next frame jump.
 */
export function artDpr() {
  return Math.min(window.devicePixelRatio || 1, 2)
}

/** 60 fps time step; a long frame (background tab) counts as at most 50 ms. */
export function frameFactor(delta: number) {
  return Math.min(delta, 50) / (1000 / 60)
}

/** CSS size in CSS pixels, backing store at the capped DPR. */
export function initCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const ctx = canvas.getContext('2d')!
  const dpr = artDpr()
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  canvas.width = dpr * width
  canvas.height = dpr * height
  ctx.scale(dpr, dpr)
  return ctx
}

export function appendCanvas(host: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  host.appendChild(canvas)
  return canvas
}

/** Calls `callback` once per real viewport change (see the resize policy). Torn down with `signal`. */
function watchResize(callback: () => void, signal: AbortSignal) {
  let frame = 0
  let query: MediaQueryList | undefined
  let width = window.innerWidth
  let height = window.innerHeight
  let density = window.devicePixelRatio
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const nextWidth = window.innerWidth
      const nextHeight = window.innerHeight
      const nextDensity = window.devicePixelRatio
      if (width === nextWidth && height === nextHeight && density === nextDensity) return
      width = nextWidth
      height = nextHeight
      density = nextDensity
      callback()
    })
  }
  const densityChanged = () => {
    watchDensity()
    schedule()
  }
  function watchDensity() {
    query?.removeEventListener('change', densityChanged)
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    query.addEventListener('change', densityChanged)
  }
  watchDensity()
  window.addEventListener('resize', schedule, { signal })
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame)
    query?.removeEventListener('change', densityChanged)
  })
}

export abstract class ArtElement extends HTMLElement {
  #abort: AbortController | null = null
  #ready = false
  #running = false
  #raf = 0
  #previousFrame = 0
  #modalOpen = false
  protected reducedMotion = false
  /** The engine has nothing left to animate (plum's tree is complete). */
  protected finished = false

  connectedCallback() {
    if (this.#abort) return
    const abort = new AbortController()
    this.#abort = abort
    const { signal } = abort
    const root = document.documentElement
    this.setAttribute('aria-hidden', 'true')

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    this.reducedMotion = motion.matches
    this.#modalOpen = root.hasAttribute('data-modal-open')

    motion.addEventListener(
      'change',
      () => {
        this.reducedMotion = motion.matches
        if (!this.#ready) return
        if (this.reducedMotion) this.renderStatic()
        this.syncMotion()
      },
      { signal },
    )
    document.addEventListener('visibilitychange', () => this.syncMotion(), { signal })
    document.addEventListener(
      'modal:change',
      (event) => {
        const open = (event as CustomEvent<{ open?: boolean }>).detail?.open
        this.#modalOpen = typeof open === 'boolean' ? open : root.hasAttribute('data-modal-open')
        this.syncMotion()
      },
      { signal },
    )

    void this.#mount(signal)
  }

  disconnectedCallback() {
    this.#abort?.abort()
    this.#abort = null
    this.#pause()
    this.#ready = false
    this.finished = false
    this.dispose()
    this.replaceChildren()
  }

  async #mount(signal: AbortSignal) {
    try {
      await this.mount(signal)
    } catch (error) {
      console.error('Unable to start background art', error)
      return
    }
    if (signal.aborted) return
    this.#ready = true
    watchResize(() => this.resize(), signal)
    if (this.reducedMotion) this.renderStatic()
    this.syncMotion()
  }

  /** The motion policy, applied immediately. */
  protected syncMotion() {
    if (!this.#ready) return
    const animate =
      !this.reducedMotion &&
      document.visibilityState === 'visible' &&
      !this.#modalOpen &&
      !this.finished
    if (animate) this.#resume()
    else this.#pause()
  }

  #resume() {
    if (this.#running) return
    this.#running = true
    this.startLoop()
  }

  #pause() {
    if (!this.#running) return
    this.#running = false
    this.stopLoop()
  }

  /** Default loop: the first frame after a resume has delta 0, so time does not jump across a pause. */
  protected startLoop() {
    this.#previousFrame = 0
    this.#raf = requestAnimationFrame(this.#loop)
  }

  protected stopLoop() {
    cancelAnimationFrame(this.#raf)
    this.#raf = 0
  }

  #loop = (timestamp: number) => {
    if (!this.#running) return
    if (!this.#previousFrame) this.#previousFrame = timestamp
    const delta = timestamp - this.#previousFrame
    this.#previousFrame = timestamp
    this.frame(delta)
    if (this.#running) this.#raf = requestAnimationFrame(this.#loop)
  }

  /** Mark the engine as done; the motion policy stops the loop. */
  protected finish() {
    this.finished = true
    this.syncMotion()
  }

  /** Build the canvas and draw the first frame. */
  protected abstract mount(signal: AbortSignal): void | Promise<void>
  protected abstract renderStatic(): void
  protected abstract resize(): void
  protected frame(_delta: number) {}
  protected dispose() {}
}
