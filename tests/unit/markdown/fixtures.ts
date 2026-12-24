/**
 * Markdown fixtures: one named case per custom syntax, rendered through the
 * real site or feed pipeline (./render.ts). `match`/`noMatch` are checked
 * against the rendered HTML; `rejects` expects the build to fail with that
 * diagnostic; `check` holds anything a regex list cannot say.
 */
import type { RenderOptions } from './render.ts'
import assert from 'node:assert/strict'
import { select } from 'hast-util-select'
import rehypeParse from 'rehype-parse'
import { unified } from 'unified'

export interface MarkdownFixture extends RenderOptions {
  name: string
  input: string
  match?: RegExp[]
  noMatch?: RegExp[]
  rejects?: RegExp
  check?: (html: string) => void
}

const parser = unified().use(rehypeParse, { fragment: true })

// Match the elements used by scripts regardless of class and attribute order.
function hasElements(...selectors: string[]) {
  return (html: string) => {
    const tree = parser.parse(html)
    for (const selector of selectors) assert.ok(select(selector, tree), selector)
  }
}

const renderedArt = /<pre\b[^>]*>\s*[^\s<][^<]*<\/pre>/

const popoverSource =
  'Mail me <Popover trigger="GPG?" label="Why no GPG?">Insecure. Use Signal [or SimpleX]{.muted}</Popover>'

const tweetSource =
  '<Tweet>\n  <p lang="en" dir="ltr">Just setting up my <a href="https://x.com/hashtag/t">twttr</a></p>&mdash; jack (@jack) <a href="https://twitter.com/jack/status/20?ref_src=twsrc%5Etfw">March 21, 2006</a>\n</Tweet>'

export const fixtures: MarkdownFixture[] = [
  // Inline attributes and spans.
  {
    name: 'inline span keeps nested emphasis',
    input: '[quiet **and strong**]{.muted}',
    match: [/<span class="muted">quiet <strong>and strong<\/strong><\/span>/],
  },
  {
    name: 'glossary definition keeps rich HTML',
    input: `[Vite]{term="Vite" definition="A <a href='/en/x'>link</a> and <mark>fast</mark>."}`,
    match: [/data-definition="A <a href=&#x27;\/en\/x&#x27;>link<\/a> and <mark>fast<\/mark>\."/],
  },
  {
    name: 'glossary term is plain text in the feed',
    input: 'A [term]{term="T" definition="D"} here',
    feed: true,
    match: [/<p>A term here<\/p>/],
  },
  {
    name: 'unterminated inline attribute fails the build',
    input: '[x]{term="T" definition="unterminated}',
    rejects: /malformed inline attribute/,
  },
  {
    name: 'a misspelt component fails the build, naming it and the likely one',
    input: 'Intro\n\n<PhotoShowcse ids="a" />\n',
    rejects: /<PhotoShowcse>.*3:1.*<photoshowcase>/,
  },

  // Text syntax.
  {
    name: 'only double tildes strike through',
    input: 'So ~some~ people, ~~struck~~ out',
    match: [/<p>So ~some~ people, <del>struck<\/del> out<\/p>/],
  },
  {
    name: 'mark keeps nested emphasis',
    input: '==a = **b**==',
    match: [/<mark>a = <strong>b<\/strong><\/mark>/],
  },

  // Images.
  {
    name: 'image title becomes the caption',
    input: '![A useful description](/image.avif "A short caption")',
    match: [
      /<figure><img src="\/image\.avif" alt="A useful description"/,
      /<figcaption>A short caption<\/figcaption>/,
    ],
    noMatch: [/ title=/],
  },
  {
    name: 'image `no-caption` drops the caption',
    input: '![Alt only|no-caption](/image.avif)',
    match: [/<figure><img src="\/image\.avif" alt="Alt only"/],
    noMatch: [/<figcaption>/],
  },
  {
    name: 'image options combine: wide + caption=',
    input: '![Wide alt|wide|caption=Wide caption](/image.avif)',
    match: [
      /<figure class="img-wide"><img src="\/image\.avif" alt="Wide alt"/,
      /<figcaption>Wide caption<\/figcaption>/,
    ],
  },
  {
    name: 'local images get their intrinsic size',
    input: '![Alt](/images/multilang.avif)',
    match: [/width="1800" height="1020"/],
  },

  // Attributify in raw HTML.
  {
    name: 'attributify: classes, self-closed icon spans, external rel',
    input:
      '<p flex="~ gap-4 wrap" class="mt--2!">\n  <a href="https://t.me/x" target="_blank"><span op75 i-mingcute-telegram-fill /> Telegram</a>\n</p>\n\nAfter',
    check: hasElements(
      'p[class~="mt--2!"].flex.flex-gap-4.flex-wrap',
      'a[href="https://t.me/x"][target="_blank"][rel="noopener"] > span.op75.i-mingcute-telegram-fill[aria-hidden="true"]',
    ),
    match: [/<\/span> Telegram<\/a>/, /<p>After<\/p>/],
    noMatch: [/ flex="|<span op75/],
  },

  // Components.
  {
    name: 'ArticleLinks takes `:`-bound props',
    input: `<ArticleLinks :links="['who-is-teslak', 'robophobia']" />\n\nAfter`,
    match: [/href="\/en\/who-is-teslak"/, /href="\/en\/robophobia"/, /<p>After<\/p>/],
    noMatch: [/<articlelinks\b/i],
  },
  {
    name: 'spoiler container',
    input: '::: spoiler Details\nHidden **content**\n:::',
    match: [/<details class="spoiler">/, /<strong>content<\/strong>/],
  },
  {
    name: 'unclosed spoiler fails the build',
    input: '::: spoiler Never closed\ncontent',
    rejects: /unclosed spoiler block/,
  },
  {
    name: 'TranslationStats and [[toc]] in the feed: plain list, no ToC',
    input: '[[toc]]\n\n# Heading\n\n<TranslationStats />',
    feed: true,
    match: [/translation-stats/],
    noMatch: [
      /<TranslationStats\b/i,
      /table-of-contents/,
      /data-locale-switch|translation-greeting|<a\b/,
    ],
  },
  {
    // The rows switch to this page in other locales; a find's page is under /finds.
    name: 'TranslationStats in a find links to the find in each locale',
    input: '<TranslationStats />',
    collection: 'finds',
    match: [/href="\/ru\/finds\/fixture"/, /href="\/de\/finds\/fixture"/],
    noMatch: [/href="\/ru"/],
  },
  {
    name: 'LightningGlow on the site: element with canvas and hidden SVG fallback',
    input: 'Before\n\n<LightningGlow />\n\nAfter',
    check: hasElements(
      'lightning-glow [data-lightning-fallback][hidden] svg',
      'lightning-glow canvas[data-lightning-canvas]',
    ),
    match: [/<\/lightning-glow>\s*<p>After<\/p>/],
  },
  {
    name: 'LightningGlow in the feed: nothing',
    input: 'Before\n\n<LightningGlow />\n\nAfter',
    feed: true,
    match: [/<p>After<\/p>/],
    noMatch: [/lightning|<svg|<canvas/i],
  },
  {
    // The tag stays on one line with its content: a blank line inside would
    // make remark treat it as an HTML block and stop parsing Markdown midway.
    name: 'Popover on the site: inline, named by its visible text',
    input: popoverSource,
    match: [
      /<info-popover class="info-popover-root" data-label="Why no GPG\?">/,
      /<button type="button" class="info-popover-trigger"/,
      /aria-expanded="false" aria-controls="info-popover-1"/,
      /<span class="info-popover-content" hidden>/,
      /<span class="muted">or SimpleX<\/span>/,
      /<p>Mail me <info-popover/,
    ],
    noMatch: [
      // `label` names the surface, never the trigger (WCAG 2.5.3).
      /<button[^>]+aria-label/,
      // Inline only: a block element here would close the surrounding paragraph.
      /<(?:div|template)[^>]+class="info-popover/,
    ],
  },
  {
    name: 'Popover in the feed: parenthesised text',
    input: popoverSource,
    feed: true,
    match: [/\(Insecure\. Use Signal <span class="muted">or SimpleX<\/span>\)/],
    noMatch: [/<Popover\b/i, /<info-popover\b/],
  },
  {
    name: 'Popover paragraphs stay inside the surrounding paragraph',
    input:
      'Mail me <Popover trigger="GPG?" label="Why?" size="prose"><p>First</p><p>Second [quiet]{.muted}</p></Popover> end',
    check: hasElements('p > info-popover.size-prose'),
    match: [
      /<p>Mail me <info-popover\b/,
      /<span class="info-popover-p">First<\/span><span class="info-popover-p">Second <span class="muted">quiet<\/span><\/span>/,
      /<\/info-popover> end<\/p>/,
    ],
    noMatch: [/data-popover-paragraph/],
  },
  {
    name: 'ascii preset: rendered at build time, localised label',
    input: '::: ascii capybara\n\n:::',
    locale: 'de',
    check: hasElements(
      'ascii-art[role="button"][tabindex="0"][aria-label="capybara (ASCII)"][data-ascii-copied="kopiert!"]',
      'ascii-art [aria-live="polite"][data-ascii-status]',
    ),
    match: [renderedArt],
  },
  {
    name: 'ascii in the feed: the art and nothing else',
    input: '::: ascii capybara\n\n:::',
    feed: true,
    match: [renderedArt],
    noMatch: [/<ascii-art\b/],
  },
  {
    name: 'ascii inline art: literal lines, trailing blanks trimmed',
    input: '::: ascii smile\n\n  (o_o)⠀\n  # not a heading\n- * -\n\n:::',
    match: [
      /aria-label="smile \(ASCII\)"[\s\S]*<pre\b[^>]*> {2}\(o_o\)\n {2}# not a heading\n- \* -<\/pre>/,
    ],
  },
  {
    name: 'ascii unknown preset fails the build',
    input: '::: ascii nosuchthing\n\n:::',
    rejects: /unknown ascii preset/,
  },
  {
    name: 'AppLink: locale prefix, external new tab, attributes pass through',
    input:
      'See <AppLink to="/photos" class="x" title="T">Photos</AppLink>, <AppLink to="/en/now">Now</AppLink> and <AppLink to="https://github.com" aria-label="GH">GitHub</AppLink>',
    locale: 'de',
    match: [
      /<a class="x" title="T" href="\/de\/photos">Photos<\/a>/,
      /<a href="\/en\/now">Now<\/a>/,
      /<a aria-label="GH" href="https:\/\/github\.com" target="_blank" rel="noopener noreferrer">GitHub<\/a>/,
    ],
  },
  {
    name: 'AppLink in the feed is absolute',
    input: 'See <AppLink to="/photos">Photos</AppLink>',
    locale: 'ru',
    feed: true,
    match: [/<a href="https:\/\/teslak\.me\/ru\/photos"[^>]*>Photos<\/a>/],
    noMatch: [/<applink\b/i],
  },
  {
    name: 'external links get rel=noopener, an authored rel wins',
    input: '[A](https://a.example) <a href="https://b.example" rel="me">B</a>',
    match: [
      /href="https:\/\/a\.example" rel="noopener" target="_blank"/,
      /href="https:\/\/b\.example" rel="me" target="_blank"/,
    ],
  },
  {
    name: 'NowEntry',
    input: '<NowEntry date="2026-06-01">\n\nHallo!\n\n</NowEntry>',
    locale: 'de',
    collection: 'pages',
    match: [/<section class="now-entry">/, /datetime="2026-06-01"/],
  },
  {
    name: 'PhotoShowcase grid: first :limit photos, localised error label',
    input: '<PhotoShowcase mode="grid" :limit="3" />',
    locale: 'de',
    match: [
      /data-photo-collection="grid"/,
      /data-photo-view-mode="cover"/,
      /data-label-error="Das Bild konnte nicht geladen werden\."/,
    ],
    noMatch: [
      /<photoshowcase\b/i,
      // Only /photos follows the view toggle.
      /data-photo-gallery/,
    ],
    check: (html) => {
      assert.equal(html.match(/<button type="button" aria-haspopup="dialog"/g)?.length, 3)
      assert.equal(
        html.match(/data-photo-index="\d"/g)?.join(),
        [0, 1, 2].map((i) => `data-photo-index="${i}"`).join(),
      )
    },
  },
  {
    name: 'PhotoShowcase unknown ids fail the build',
    input: '<PhotoShowcase ids="tower,no-such-photo,nor-this" />',
    rejects: /\[PhotoShowcase\] Missing photo ids: no-such-photo, nor-this/,
  },
  {
    name: 'PhotoShowcase in the feed: absolute thumbnails only',
    input: '<PhotoShowcase mode="slide" ids="tower,mountains" />',
    feed: true,
    noMatch: [/<photoshowcase\b|data-photo|<button/i],
    check: (html) =>
      assert.equal(
        html.match(/<img src="https:\/\/teslak\.me\/photos\/thumbs\/[0-9a-f]+\.avif" alt=""/g)
          ?.length,
        2,
      ),
  },
  {
    name: '[[toc]] and heading ids from formatted text; focusable headings',
    input: '[[toc]]\n\n# Results ==fast== and [quiet]{.muted}',
    match: [/href="#results-fast-and-quiet">Results fast and quiet<\/a>/],
    check: hasElements(
      'h1#results-fast-and-quiet[tabindex="-1"] a.header-anchor[href="#results-fast-and-quiet"][aria-hidden="true"][tabindex="-1"]',
    ),
  },
  {
    name: 'alerts are titled like GitHub: "Note", not "NOTE"',
    input: '> [!NOTE]\n> Body\n\n> [!CAUTION]\n> Careful',
    match: [/<\/svg>Note<\/p>/, /<\/svg>Caution<\/p>/],
    noMatch: [/NOTE|CAUTION/],
  },
  {
    name: 'an alert look becomes a class and leaves the text',
    input: '> [!NOTE gloss]\n> Body',
    check: hasElements('.markdown-alert.markdown-alert-note.alert-gloss'),
    match: [/<p>Body<\/p>/],
    noMatch: [/\[!/],
  },
  {
    name: 'a misspelt alert look fails the build',
    input: '> [!NOTE glos]\n> Body',
    rejects: /unknown alert look "glos"/,
  },
  {
    name: 'TextCopy block',
    input: '<TextCopy text="pnpm install" />',
    check: hasElements(
      '[data-text-copy][data-value="pnpm install"] > button.text-copy-button[type="button"][aria-label="Copy"] > [aria-hidden="true"]',
    ),
  },
  {
    name: 'TextCopy in the feed is code',
    input: '<TextCopy text="pnpm i" />',
    feed: true,
    match: [/<p><code>pnpm i<\/code><\/p>/],
  },
  {
    name: 'Tweet: byline, last status link, no nested anchors',
    input: tweetSource,
    check: hasElements(
      '.tweet-card a[href="https://twitter.com/jack/status/20"][target="_blank"][rel~="noopener"][rel~="noreferrer"]',
    ),
    match: [
      /<div class="tweet-author">jack<\/div><div class="tweet-handle">@jack<\/div>/,
      />March 21, 2006<\/a>/,
    ],
    noMatch: [/href="#"|&#x26;mdash;|— jack|ref_src/, /<a [^>]*>(?:(?!<\/a>)[\s\S])*<a /],
  },
  {
    name: 'Tweet in the feed is a blockquote',
    input: tweetSource,
    feed: true,
    match: [
      /<blockquote>[\s\S]*Just setting up[\s\S]*<p>— jack \(@jack\) <a href="https:\/\/twitter\.com\/jack\/status\/20"/,
    ],
    noMatch: [/tweet-card|<tweet/i],
  },
  {
    name: 'PostNoticeBanner: translated notice',
    input: '<PostNoticeBanner original-locale="ru" />',
    locale: 'de',
    match: [/Noch nicht übersetzt; die Version auf RU wird angezeigt/],
  },
  {
    name: 'YouTubeEmbed: the play button belongs to the requested video',
    input: '<YouTubeEmbed id="abc" />',
    check: hasElements(
      '[data-youtube-embed][data-src*="/embed/abc?"][data-title="YouTube video player - abc"] button[data-youtube-trigger]',
    ),
  },
  {
    name: 'multi-line component tag is not wrapped in a paragraph',
    input: 'Before\n\n<MediaCard\n  image="/a.avif"\n  title="T"\n/>\n\nAfter',
    check: hasElements('p + div.media-card.media-card--aside'),
    match: [/<p>Before<\/p>/],
    noMatch: [/<p>\s*<div/],
  },

  // Sources.
  {
    name: 'sources block: numbered refs, localised heading, backrefs',
    input:
      '[Mention](https://example.com)\n\n<!-- sources -->\n- [Example](https://example.com)\n<!-- /sources -->',
    locale: 'de',
    match: [/id="src-ref-1"/, />Quellen</, /class="source-backref"/],
  },
  {
    name: 'unreferenced source fails the build',
    input: '<!-- sources -->\n- [Unused](https://example.com)\n<!-- /sources -->',
    rejects: /is not referenced in the article body/,
  },
]
