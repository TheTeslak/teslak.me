/**
 * The search sub-nav's strings: SearchSubNav.astro builds them on the server
 * and hands them to the controller (src/scripts/search-sub-nav.ts) as
 * `data-labels`. One key list for both sides. Pure, with no imports, because
 * the controller ships to the browser.
 */
export const SEARCH_LABEL_KEYS = [
  'notes',
  'articles',
  'finds',
  'onlyLanguage',
  'searchPlaceholder',
  'searchClose',
  'searchLoading',
  'searchNoResults',
  'searchError',
  'durationSuffix',
] as const

export type SearchLabels = Record<(typeof SEARCH_LABEL_KEYS)[number], string>
