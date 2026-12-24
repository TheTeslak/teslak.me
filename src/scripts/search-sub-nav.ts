/**
 * The search sub-nav controller (SearchSubNav.astro): open and close, the
 * only-my-language filter, type-to-search and ⌘K, and the result list. What
 * matches and how it ranks is src/search/engine.ts.
 */
import { resultCardHtml, searchSite } from '../search/engine.ts'
import { SEARCH_LABEL_KEYS } from '../search/labels.ts'
import { requireElements, requireJson } from './dom.ts'
import { loadPagefind, resetPagefind } from './pagefind.ts'
import { isDismissKey, mayFireShortcut } from './shortcuts.ts'

function init(root: HTMLElement) {
  const locale = root.dataset.locale || 'en'
  const labels = requireJson(root, 'search', 'labels', SEARCH_LABEL_KEYS)
  const cardLabels = {
    types: { note: labels.notes, find: labels.finds, blog: labels.articles },
    durationSuffix: labels.durationSuffix,
  }
  const {
    filter,
    filterIcon,
    navigation,
    tabsScrollArea,
    tabsScroll,
    openButton,
    form,
    input,
    closeButton,
    panel,
    status,
    results,
    content,
  } = requireElements(root, 'search', {
    filter: ['[data-language-filter]', HTMLButtonElement],
    filterIcon: '[data-language-filter-icon]',
    navigation: '[data-search-navigation]',
    tabsScrollArea: '[data-tabs-scroll-area]',
    tabsScroll: '[data-tabs-scroll]',
    openButton: ['[data-search-open]', HTMLButtonElement],
    form: '[data-search-form]',
    input: ['[data-search-input]', HTMLInputElement],
    closeButton: ['[data-search-close]', HTMLButtonElement],
    panel: '[data-search-panel]',
    status: '[data-search-status]',
    results: '[data-search-results]',
    content: '[data-search-content]',
  })
  let timer = 0
  /** Rises with every search and on closing, so a slow answer to an old query is dropped. */
  let current = 0

  const updateTabsOverflow = () => {
    const atStart = tabsScroll.scrollLeft <= 1
    const atEnd =
      tabsScroll.scrollWidth <= tabsScroll.clientWidth ||
      tabsScroll.scrollLeft + tabsScroll.clientWidth >= tabsScroll.scrollWidth - 1
    tabsScrollArea.classList.toggle('scrolled-start', atStart)
    tabsScrollArea.classList.toggle('scrolled-end', atEnd)
  }
  tabsScroll.addEventListener('scroll', updateTabsOverflow, {
    passive: true,
  })
  window.addEventListener('resize', updateTabsOverflow, {
    passive: true,
  })
  requestAnimationFrame(updateTabsOverflow)

  // The event carries the value and the list renders from it, so the filter
  // still works for this page when storage refuses the write; remembering it
  // across pages is best effort.
  const setOnlyLocale = (enabled: boolean) => {
    try {
      localStorage.setItem('teslak-only-language', String(enabled))
    } catch {}
    filter.dataset.active = String(enabled)
    filter.setAttribute('aria-pressed', String(enabled))
    filterIcon.className = enabled ? 'i-carbon-checkbox-checked' : 'i-carbon-checkbox'
    document.documentElement.dispatchEvent(
      new CustomEvent('teslak-only-language-change', { detail: enabled }),
    )
  }
  /** `undefined` when storage cannot be read: the caller keeps what it has. */
  const readOnlyLocale = () => {
    try {
      return localStorage.getItem('teslak-only-language') === 'true'
    } catch {
      return undefined
    }
  }
  setOnlyLocale(readOnlyLocale() ?? false)
  // A page restored from the back/forward cache missed a change made since.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) setOnlyLocale(readOnlyLocale() ?? filter.dataset.active === 'true')
  })
  filter.addEventListener('click', () => setOnlyLocale(filter.dataset.active !== 'true'))

  function showStatus(text: string) {
    status.hidden = !text
    status.textContent = text
  }

  async function search() {
    const run = ++current
    const query = input.value.trim()
    if (!query) {
      results.replaceChildren()
      showStatus('')
      // Opening the field warms the index up; a failure shows on the first query.
      loadPagefind().catch(() => void resetPagefind())
      return
    }
    if (!results.hasChildNodes()) showStatus(labels.searchLoading)
    try {
      const hits = await searchSite(await loadPagefind(), query)
      if (run !== current) return
      results.replaceChildren(
        ...hits.map((hit) => {
          const card = document.createElement('div')
          card.className = 'search-result-card'
          card.innerHTML = resultCardHtml(hit, locale, cardLabels)
          return card
        }),
      )
      showStatus(hits.length ? '' : labels.searchNoResults)
    } catch (error) {
      console.error('[search]', error)
      await resetPagefind()
      if (run !== current) return
      // A failed load is not an empty result; typing again retries.
      results.replaceChildren()
      showStatus(labels.searchError)
    }
  }

  async function open(initial = '') {
    window.clearTimeout(timer)
    navigation.hidden = true
    openButton.hidden = true
    filter.hidden = true
    form.hidden = false
    panel.hidden = false
    content.hidden = true
    input.value = initial
    input.focus()
    await search()
  }
  function close() {
    navigation.hidden = false
    openButton.hidden = false
    // Finds keeps the same vertical rhythm with an invisible, inert filter.
    filter.hidden = false
    form.hidden = true
    panel.hidden = true
    content.hidden = false
    window.clearTimeout(timer)
    current++
    input.value = ''
    results.replaceChildren()
    openButton.focus()
    requestAnimationFrame(updateTabsOverflow)
  }

  openButton.addEventListener('click', () => void open())
  closeButton.addEventListener('click', close)
  input.addEventListener('input', () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void search(), 200)
  })
  // Type-to-search only from the page itself: never from a
  // control and never for Space, which scrolls the page. ⌘K / Ctrl+K and
  // Escape work from the search field too.
  document.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'k' && mayFireShortcut(event, { modifiers: 'primary' })) {
      event.preventDefault()
      form.hidden ? void open() : close()
    } else if (!form.hidden && isDismissKey(event)) {
      event.preventDefault()
      close()
    } else if (
      form.hidden &&
      event.key.length === 1 &&
      event.key !== ' ' &&
      mayFireShortcut(event, { modifiers: 'text', focus: 'outside-controls' })
    ) {
      event.preventDefault()
      void open(event.key)
    }
  })
}

document.querySelectorAll<HTMLElement>('[data-search-subnav]').forEach(init)
