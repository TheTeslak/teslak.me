// Re-decides, with the reader's clock, what the build decided with its own
// (the rules are `src/utils/recency.ts`). A static page outlives
// its build: without this, a post stays 🌱 and a December date stays
// year-less for as long as nothing is deployed.
//
// - `[data-recent-from][data-recent-until]`: the 🌱 badge, rendered `hidden`
//   (no stale badge without JavaScript); shown while the window is open.
// - `time[data-date-locale]`: a date that carries its year only when that is
//   not the current year (`formatDate(…, false)`), relabelled if it changed.
// - `time.now-entry-date[data-year]`: `<NowEntry>` (rehype-components.ts),
//   a long day-and-month format with the same year rule.
import { formatDate } from '../utils/dates.ts'
import { isInWindow, showsYear } from '../utils/recency.ts'
import { onMarkup } from './markup.ts'

const now = new Date()

function setText(element: HTMLElement, label: string) {
  if (label && element.textContent !== label) element.textContent = label
}

onMarkup((root) => {
  root.querySelectorAll<HTMLElement>('[data-recent-from][data-recent-until]').forEach((badge) => {
    const { recentFrom: from = '', recentUntil: until = '' } = badge.dataset
    badge.hidden = !isInWindow({ from, until }, now)
  })

  root.querySelectorAll<HTMLTimeElement>('time[data-date-locale]').forEach((time) => {
    setText(time, formatDate(time.dateTime, false, time.dataset.dateLocale, now))
  })

  root.querySelectorAll<HTMLTimeElement>('time.now-entry-date[data-year]').forEach((time) => {
    const match = time.dateTime.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (!match) return
    const year = Number(time.dataset.year)
    const date = new Date(year, Number(match[2]) - 1, Number(match[3]))
    const lang = document.documentElement.lang || 'en'
    const formatted = new Intl.DateTimeFormat(lang, {
      day: 'numeric',
      month: 'long',
      ...(showsYear(year, now) ? { year: 'numeric' } : {}),
    }).format(date)
    setText(time, lang.startsWith('ru') ? formatted.replace(/\s*г\.$/, '') : formatted)
  })
})
