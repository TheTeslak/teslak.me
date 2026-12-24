/**
 * The photo loading budget, shared by every gallery, carousel and the viewer.
 *
 * `loadPhotoViewer` imports `photo-viewer-engine.ts`, which brings both
 * PhotoSwipe and its stylesheet, so neither is on any page until a reader hovers,
 * focuses or opens a photo.
 */
interface PhotoConnection extends EventTarget {
  saveData?: boolean
  effectiveType?: string
  downlink?: number
}

export function getPhotoConnection() {
  return typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & { connection?: PhotoConnection }).connection
}

export function canPrefetchPhotos() {
  if (typeof document === 'undefined' || document.hidden) return false
  const connection = getPhotoConnection()
  return (
    !connection?.saveData &&
    !['slow-2g', '2g'].includes(connection?.effectiveType ?? '') &&
    !(connection?.downlink && connection.downlink < 1)
  )
}

/**
 * A failed chunk must reject, so the next attempt can retry. Vite's preload
 * helper reports the failure as a cancelable `vite:preloadError`, and
 * chunk-reload.ts cancels it (to reload once instead) — after which the
 * `import()` *resolves* to `undefined`. Treat that as the failure it is.
 * (The imports sit in their own functions because Vite folds an
 * `import().then(…)` chain into the helper, where this check would never see
 * the `undefined`.)
 */
function loaded<T>(module: T | undefined): T {
  if (!module) throw new Error('photo viewer chunk failed to load')
  return module
}

const importEngine = () => import('./photo-viewer-engine')
const importShell = () => import('./photo-viewer')

let viewerModule: Promise<typeof import('./photo-viewer-engine')> | undefined

/** Shared by intentional hover/focus warmup and actual opening; failures can retry. */
export function loadPhotoViewer() {
  viewerModule ??= importEngine()
    .then(loaded)
    .catch((error) => {
      viewerModule = undefined
      throw error
    })
  return viewerModule
}

let shellModule: Promise<typeof import('./photo-viewer')> | undefined

/**
 * The viewer's own state machine (photo-viewer.ts, ~5 KB) is not on the page
 * either: the first open or warm-up imports it, in parallel with PhotoSwipe,
 * so the per-page JS budget only carries the triggers. Same retry rule.
 */
export function loadPhotoViewerShell() {
  shellModule ??= importShell()
    .then(loaded)
    .catch((error) => {
      shellModule = undefined
      throw error
    })
  return shellModule
}

interface PhotoTask {
  image: HTMLImageElement
  start: () => void
  started: boolean
  cleanup: () => void
}

interface PhotoJob {
  url: string
  tasks: Set<PhotoTask>
  active: boolean
}

// Share the budget across galleries and PhotoSwipe. Cache bytes in the browser,
// not in a second Blob cache. Concurrent consumers of a URL share one queue job.
const jobs = new Map<string, PhotoJob>()
const maxSpeculativeLoads = 2
let activeLoads = 0

function finishTask(job: PhotoJob, task: PhotoTask) {
  if (!job.tasks.delete(task)) return
  task.cleanup()
  if (!job.tasks.size && jobs.get(job.url) === job) {
    jobs.delete(job.url)
    if (job.active) activeLoads--
    queueMicrotask(drainQueue)
  }
}

function startTask(job: PhotoJob, task: PhotoTask) {
  if (task.started || !job.tasks.has(task)) return
  task.started = true
  task.image.fetchPriority = 'low'
  task.image.decoding = 'async'
  const complete = () => queueMicrotask(() => finishTask(job, task))
  task.image.addEventListener('load', complete, { once: true })
  task.image.addEventListener('error', complete, { once: true })
  task.cleanup = () => {
    task.image.removeEventListener('load', complete)
    task.image.removeEventListener('error', complete)
  }
  try {
    task.start()
    if (!task.image.getAttribute('src') || task.image.complete) complete()
  } catch (error) {
    complete()
    console.error('Unable to preload photo', error)
  }
}

function drainQueue() {
  if (!canPrefetchPhotos()) return
  for (const job of jobs.values()) {
    if (!job.active) {
      if (activeLoads >= maxSpeculativeLoads) continue
      job.active = true
      activeLoads++
    }
    for (const task of job.tasks) startTask(job, task)
  }
}

/** Only queued work is cancellable; already-started image requests may finish. */
export function queuePhotoPrefetch(url: string, image: HTMLImageElement, start: () => void) {
  if (!canPrefetchPhotos()) return () => {}
  const job = jobs.get(url) ?? { url, tasks: new Set<PhotoTask>(), active: false }
  jobs.set(url, job)
  const task: PhotoTask = { image, start, started: false, cleanup: () => {} }
  job.tasks.add(task)
  // Never start synchronously: consumers must finish registering their state.
  queueMicrotask(drainQueue)
  return () => {
    if (!task.started) {
      finishTask(job, task)
    }
  }
}

/** Explicit navigation bypasses the speculative queue and upgrades in-flight work. */
export function prioritizePhoto(url: string) {
  const job = jobs.get(url)
  if (!job) return
  for (const task of job.tasks) {
    if (task.started) task.image.fetchPriority = 'high'
    else finishTask(job, task)
  }
}
