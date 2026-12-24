/**
 * Time-relative display decisions — the 🌱 "recent" badge and "show the year
 * only when it is not this year" — as pure functions of an explicit `now`.
 *
 * The site is static, so a decision taken at build time goes stale while
 * nothing is deployed. The build therefore renders the *inputs*
 * (`data-recent-from`/`-until`, `<time datetime>`), and `src/scripts/recency.ts`
 * re-decides in the reader's browser with these same functions.
 *
 * Imports nothing, so it is safe in client bundles.
 */

const DAY_MS = 24 * 60 * 60 * 1000
/** A post is recent for 15 days after it was published or last updated. */
export const RECENT_DAYS = 15
/** …and from one day before, for time zones and slightly early scheduling. */
const GRACE_DAYS = 1

export interface RecentWindow {
  /** Exclusive bounds, as ISO instants. */
  from: string
  until: string
}

/** The interval in which a post shows 🌱, or undefined without a valid date. */
export function recentWindow(
  date: string | Date | undefined,
  updated?: string | Date,
): RecentWindow | undefined {
  if (!date) return undefined
  const effective = new Date(updated || date).getTime()
  if (Number.isNaN(effective)) return undefined
  return {
    from: new Date(effective - GRACE_DAYS * DAY_MS).toISOString(),
    until: new Date(effective + RECENT_DAYS * DAY_MS).toISOString(),
  }
}

export function isInWindow(window: RecentWindow, now: Date | number = Date.now()): boolean {
  const time = typeof now === 'number' ? now : now.getTime()
  return Date.parse(window.from) < time && time < Date.parse(window.until)
}

export function isRecentPost(
  date: string | Date | undefined,
  updated?: string | Date,
  now: Date | number = Date.now(),
): boolean {
  const window = recentWindow(date, updated)
  return !!window && isInWindow(window, now)
}

/**
 * The window to render as `data-recent-*` on a badge, or undefined when no
 * reader can ever see the badge again (the window ended before the build).
 * The badge itself is rendered `hidden`: a reader without JavaScript never
 * sees a stale 🌱, and a reader with it sees one only while it is true.
 */
export function badgeWindow(
  date: string | Date | undefined,
  updated?: string | Date,
  buildTime: Date | number = Date.now(),
): RecentWindow | undefined {
  const window = recentWindow(date, updated)
  if (!window) return undefined
  const time = typeof buildTime === 'number' ? buildTime : buildTime.getTime()
  return time < Date.parse(window.until) ? window : undefined
}

/** Whether a date in `year` is written with its year, seen at `now`. */
export function showsYear(year: number, now: Date = new Date()): boolean {
  return year !== now.getFullYear()
}
