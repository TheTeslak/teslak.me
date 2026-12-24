// Which posts are listed, routed and distributed, decided from frontmatter `type`, `draft`,
// `date` and `robots`.
export interface PostVisibilityFrontmatter {
  date?: string | Date
  draft?: boolean
  robots?: string
  type?: string
}

export function isDraftPost(type?: string): boolean {
  if (!type) return false
  return type.split('+').includes('draft')
}

export function isClipPost(type?: string): boolean {
  if (!type) return false
  const types = type.split('+')
  return types.includes('clip') || types.includes('clipping')
}

export function isFindPost(type?: string): boolean {
  if (!type) return false
  return type.split('+').includes('find')
}

export function isHiddenPost(type?: string): boolean {
  if (!type) return false
  return type.split('+').includes('hidden')
}

export function hasNoindexRobots(robots?: string): boolean {
  return (
    typeof robots === 'string' &&
    robots.split(',').some((directive) => directive.trim().toLowerCase() === 'noindex')
  )
}

/**
 * Returns true if the post should appear in public lists and navigation.
 * Hidden: posts without a date, posts with `draft: true` flag, posts where
 * "draft" is the only type, and any "hidden" one: those open by direct link only.
 * Visible with 🚧 indicator: combined types like "note+draft" or "blog+draft".
 */
export function isPostVisible(frontmatter: PostVisibilityFrontmatter): boolean {
  if (!frontmatter.date) return false
  if (frontmatter.draft) return false
  const types = (frontmatter.type || '').split('+').filter(Boolean)
  if (isHiddenPost(frontmatter.type)) return false
  if (types.length === 1 && types[0] === 'draft') return false
  return true
}

export function isPostRoutable(frontmatter: PostVisibilityFrontmatter): boolean {
  // Hidden drafts and hidden posts keep their physical preview URL but must not
  // spread to every site locale. A clip is visible, so it does get aliases.
  return isPostVisible(frontmatter)
}

/**
 * Returns true if the post may be distributed as far as its date, `draft` and
 * `type` go, whatever its own `robots` says. When false, the page must say
 * `noindex, nofollow` and a frontmatter `robots` can only add to that.
 */
export function isPostEligible(frontmatter: PostVisibilityFrontmatter): boolean {
  return (
    isPostVisible(frontmatter) &&
    !isDraftPost(frontmatter.type) &&
    !isClipPost(frontmatter.type) &&
    !isHiddenPost(frontmatter.type)
  )
}

/**
 * Returns true if the post may be **distributed**: sitemap and feeds. Draft,
 * clip and hidden status protects work from distribution without removing its
 * public URL.
 *
 * Deliberately *not* the filter for the on-site search index —
 * `scripts/search-index.ts` uses `isPostVisible`, so anything reachable by URL
 * is findable on the site itself.
 */
export function isPostIndexable(frontmatter: PostVisibilityFrontmatter): boolean {
  return isPostEligible(frontmatter) && !hasNoindexRobots(frontmatter.robots)
}
