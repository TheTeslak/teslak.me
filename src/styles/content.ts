/**
 * Styles for rendered Markdown: the custom components (rehype-components.ts),
 * the article chrome and glossary (post.css), and the photo grids and
 * carousels that content can embed (photo-markup.ts). Imported by every page
 * that renders `<Content />` — ArticlePage.astro and the static pages (home,
 * now, photos) — so pages without Markdown do not download them.
 *
 * `.prose` typography itself (prose.css, markdown.css) is global: list pages,
 * 404 and projects use `.prose` too. Layers: src/styles/layers.css.
 */
import './mdx-components.css'
import './post.css'
import './photos.css'
