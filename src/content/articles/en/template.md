---
title: Template
date: 2026-02-28T00:00:00+00:00
updated: 2026-12-23T00:00:00+00:00
lang: en
description: How to write an article for this blog, from frontmatter to the last check, with a live example of every block.
type: draft
telegram: https://t.me/post_link
twitter: https://x.com/username/status/1234567890
tags:
  - template
  - markdown
sources: true
---

A working reference for new articles. Copy the frontmatter, take the blocks you need and go through [the last check](#before-publishing) at the end. The samples on this page are live: what you see is what an article gets.

[[toc]]

---

## Start an article

Create `src/content/articles/<locale>/<slug>.md`. The slug is lowercase words joined with hyphens and becomes the address: `en/my-article.md` opens at `/en/my-article`.

```yaml
---
title: My Article
description: One or two sentences for search results and link previews.
date: 2026-03-24
lang: en # must match the folder
type: blog+draft # drop "+draft" to publish
---
```

- **Quotes.** A title or description with a colon inside needs them: `title: "Iceland: a country on a rift"`.
- **Unknown fields.** A misspelt field or value stops the build, so a typo never passes silently.
- **Translations.** The same slug in another locale folder is the same article in another language. A language without its own file gets the English text (or the only one there is) with a "not translated" notice.

---

## Compound articles

A long study can be one article made of several files. Readers get a single text and a single table of contents. Each part keeps its own address, title, description and preview picture, so search engines and shared links lead straight to it.

One file is the opening. It names the parts in reading order:

```yaml
---
title: "Iceland: a country on a rift"
description: How four hundred thousand people live on volcanoes.
date: 2026-11-18
lang: en
type: blog
image: /og/pages/iceland.png # 1200x630, for link previews
cover: /images/iceland.avif # square, for lists
parts:
  - iceland-land
  - iceland-economy
  - iceland-language
---

The introduction goes here, before the first part.
```

A part is an ordinary article file. Nothing in it mentions the whole:

```yaml
---
title: "Economy: fish, aluminium, tourists"
description: What the country sells and what it costs.
date: 2026-11-25
lang: en
type: blog
image: /og/pages/iceland-economy.png
---
```

### The square picture

In lists a compound article shows its title, description and parts beside a square picture, 240 px on a computer and 96 px on a phone.

- **`cover`** is a picture made for this place. Use a square of 720×720 or more, so it stays sharp on dense screens.
- **Without `cover`** the list takes the middle of `image`. A 1200×630 picture loses almost half of its width, so text near the edges is cut off.
- **Other shapes** are cropped to the middle as well. Keep the subject in the centre.

`cover` works only in the opening file. It does not replace `image`, which link previews still use.

### What to expect

| Question | Answer |
| :--- | :--- |
| Which date does the list show? | One, for the whole: the newest `date` among the opening and its parts. |
| What moves the article up the list? | A new part. Editing an old one does not. |
| When does a part get 🌱? | For 15 days after its `date`, or after `updated` if it has one. |
| How do I hold a part back? | Give it `type: draft`. Readers do not see it in the whole, and you can open it alone at its own address. |
| Where do discussion links go? | `telegram`, `twitter` and `mastodon` belong in the opening. In a part they are not shown. |
| Can a part have audio? | Not yet: the player is not shown in compound articles. |

The build stops if a part does not exist, belongs to two articles or has parts of its own, and if translations of the opening list different parts.

`parts` is for one text split into files. Separate articles on a common theme are better joined with [article cards](#article-cards-articlelinks).

---

## Frontmatter reference

Only `title` and `lang` are required. Without `date` an article stays out of every list and shows no date line.

### Text and dates

| Field | What it does |
| :--- | :--- |
| `title` | The name in lists, search, feeds and the browser tab |
| `display` | Another title for the page itself |
| `subtitle` | A line in italics under the title |
| `description` | Search results and link previews. In lists, only for compound articles |
| `excerpt` | Used where there is no `description`; by default the opening of the text |
| `date` | Publication date |
| `updated` | Shown next to the date, and brings back 🌱 for 15 days |
| `duration` | Reading time in minutes, `8` or `8min`; estimated at 200 words a minute if omitted |
| `tags` | Keywords for search |
| `place`, `placeLink` | Where it was written, with an optional map link |

### Pictures and appearance

| Field | What it does |
| :--- | :--- |
| `image` | 1200×630 PNG or JPEG for link previews and the audio player; `/og.jpg` if omitted |
| `cover` | Square picture of a [compound article](#the-square-picture) in lists |
| `pic` | Small picture inside the title, see below |
| `art` | Lets the reader turn on background art with the arrow keys: `random`, `plum`, `cellular` or `topography`. The value does not choose the style |
| `tocAlwaysOn` | Keeps the `[[toc]]` list visible on a computer, not only on hover |

```yaml
pic:
  src: /avatar.avif
  r: full # corners: full, md or sm
  link: /en/who-is-teslak
  text: Teslak # the words of the title that become the link
```

### Links and distribution

| Field | What it does |
| :--- | :--- |
| `type`, `draft` | Where the article appears, see [Visibility](#visibility) |
| `parts` | Makes this file the opening of a [compound article](#compound-articles) |
| `backlink` | Slug, or list of slugs, of the parent shown above the title (`⬑ Parent`). The parent lists this article at its end. Without the field, the articles that link here are shown as parents |
| `redirect` | The list entry opens this address instead of the article |
| `telegram`, `twitter`, `mastodon` | Discussion links at the end |
| `sources` | Turns on the [list of sources](#sources) |
| `audio` | Turns on the [voiceover](#audio) |
| `open` | `true` lets AI training crawlers read the text |
| `robots` | Extra directives for search engines, such as `noindex` |

---

## Visibility

Every file is published at its address, drafts included. `type` decides who finds it.

| `type` | Lists | Site search | Feeds, sitemap | On the page |
| :--- | :---: | :---: | :---: | :--- |
| `blog` *(default)* | Articles | ✅ | ✅ | |
| `note` | Notes | ✅ | ✅ | |
| `blog+draft`, `note+draft` | ✅ with 🚧 | ✅ | ❌ | Draft banner and 🚧 |
| `clip` | ❌ | ✅ | ❌ | "clip" badge |
| `draft` | ❌ | ❌ | ❌ | Draft banner and 🚧 |
| `hidden`, `blog+hidden`, `note+hidden` | ❌ | ❌ | ❌ | |

`hidden` is for a text you share by link. `draft: true` hides an article of any type like `draft` does and shows the banner without 🚧.

> [!WARNING]
> No type makes a text private. Anyone with the address can open it, and the source is in the repository.

A clip keeps someone else's text or a transcript next to the article that quotes it: see the [sample clip](/en/sample-clip). Its parent link above the title comes from the link in this sentence.

---

## Text

**Bold**, _italic_, ~~strikethrough~~, `inline code`, [links](https://example.com) and ==highlighted text==. A single line break is kept as a line break.

### Lists and tables

```markdown
- First item
- Second item
  - Nested item

1. Step one
2. Step two

| Part | Words |
| :--- | ---: |
| Land | 2,400 |
| Economy | 3,100 |
```

- First item
- Second item
  - Nested item

1. Step one
2. Step two

| Part | Words |
| :--- | ---: |
| Land | 2,400 |
| Economy | 3,100 |

### Quotes

> A standard blockquote for a key point or an excerpt.

For an epigraph, wrap the text in `<span class="quote-wisper">`:

> <span class="quote-wisper">"But somehow, there seems to be something, <br>
> something makes me hard to breathe."</span>

### Glossary terms

A dashed underline on the word. The definition opens in the margin on a computer and in a sheet from the bottom on a phone. `term` may differ from the visible text.

```markdown
[gradient descent]{term="Gradient Descent" definition="An iterative optimization algorithm for finding a local minimum of a differentiable function."}
```

In machine learning, [gradient descent]{term="Gradient Descent" definition="An iterative optimization algorithm for finding a local minimum of a differentiable function."} is used to minimize the loss function.

The definition accepts HTML; use single quotes inside it:

```markdown
[Vite]{term="Vite" definition="A build tool with a fast <a href='https://vite.dev'>dev server</a> and <mark>native ES modules</mark>."}
```

This site is built with [Vite]{term="Vite" definition="A build tool with a fast <a href='https://vite.dev'>dev server</a> and <mark>native ES modules</mark>."} under the hood.

### Popover

For an aside that is longer than a definition or answers a question.

```html
<Popover trigger="Why no GPG?" label="Why no GPG?"><p>Email is fundamentally insecure. For private messaging, use Signal.</p></Popover>
```

<Popover trigger="Why no GPG?" label="Why no GPG?"><p>Email is fundamentally insecure. For private messaging, use Signal.</p></Popover>

### Spoiler

Collapsed until clicked: long lists, optional detail, plot twists. Any Markdown works inside.

```markdown
::: spoiler Click to expand

This content is hidden until the reader clicks the summary. You can put any Markdown here: **bold**, `code`, lists, images, etc.

:::
```

::: spoiler Click to expand

This content is hidden until the reader clicks the summary. You can put any Markdown here: **bold**, `code`, lists, images, etc.

:::

### Coloured text

UnoCSS classes work as attributes of an HTML tag. Write colour codes in lower case, or the colour is lost. `[text]{.muted}` is the short form for grey text.

```html
<code important-text-lime>test</code> <code important-text-purple>lint</code>
<b important-text-hex-e3b65e>Velocity</b> <b important-text-hex-80bedf>Quality</b>
```

<code important-text-lime>test</code> <code important-text-purple>lint</code> <code important-text-cyan>build</code> <code important-text-orange>script</code> <code important-text-green>frontend</code>

<b important-text-hex-e3b65e>Velocity</b>, <b important-text-hex-d777b1>Scope</b>, <b important-text-hex-80bedf>Quality</b> and [a muted remark]{.muted}.

### Text above words

The HTML `<ruby>` tag puts a translation or pronunciation above a word. Keep the brackets in `<rp>`: they appear where ruby is not supported.

```html
<ruby lang="ja">東京<rp>(</rp><rt>Tokyo</rt><rp>)</rp></ruby>
<ruby lang="ru">Медведь<rp>(</rp><rt>Bear</rt><rp>)</rp></ruby>
```

<ruby lang="ja">東京<rp>(</rp><rt>Tokyo</rt><rp>)</rp></ruby> and <ruby lang="ru">Медведь<rp>(</rp><rt>Bear</rt><rp>)</rp></ruby>.

---

## Pictures

Put files in `public/images/` and run `pnpm images`: it makes the smaller versions for phones.

### Images

The text in brackets describes the picture for those who cannot see it and becomes the caption. Options follow after `|`, in any order.

| Write | Get |
| :--- | :--- |
| `![Alt](/images/a.avif)` | Column width, caption from the description |
| `![Alt\|caption=Short](/images/a.avif)` | A caption that differs from the description |
| `![Alt\|no-caption](/images/a.avif)` | No caption; the description stays for screen readers |
| `![Alt\|wide](/images/a.avif)` | Wider than the column on a computer |

Options combine: `![Alt|wide|caption=Short](/images/a.avif)`.

![A collage of Teslak avatars|caption=Column width, own caption](/images/avatars.avif)

![A collage of Teslak avatars|wide|no-caption](/images/avatars.avif)

### Diagrams in dark mode

For SVG diagrams or charts designed for a light background, apply `dark:filter-invert` so colors automatically invert in dark mode. This attribute is preserved in the lightbox overlay.

```html
<img src="/images/waves.svg" dark:filter-invert alt="Three intersecting waves on a dotted grid" />
```

<img src="/images/waves.svg" dark:filter-invert alt="Three intersecting waves on a dotted grid" />

### Photos from the gallery (`PhotoShowcase`)

Photos from `photos/catalog.ts`, by `ids` in the order you give, or the first `:limit` of the catalog.

`<PhotoShowcase mode="slide" ids="tower,mountains" />`

<PhotoShowcase mode="slide" ids="tower,mountains" />

`<PhotoShowcase mode="grid" :limit="8" />`

<PhotoShowcase mode="grid" :limit="8" />

---

## Cards and embeds

### Article cards (`ArticleLinks`)

Each card shows the title and the opening text of the article. Line breaks become spaces. The card ignores the `description` and `excerpt` fields. Pass slugs without the locale or `.md`. An article with no file in this language is skipped.

`<ArticleLinks :links="['who-is-teslak', 'robophobia', 'no-single-language']" />`

<ArticleLinks :links="['who-is-teslak', 'robophobia', 'no-single-language']" />

### Media card (`MediaCard`)

A picture with a title: a book, a person, a product. By default the text stands to the right of the picture.

```html
<MediaCard
  image="https://covers.openlibrary.org/b/id/12818862-M.jpg"
  title="The Master and Margarita"
  subtitle="Mikhail Bulgakov · 1967"
  description="A novel about the Devil's visit to Soviet Moscow. About cowardice, honesty, and immortality. One of the most quoted and important texts of 20th-century Russian literature."
/>
```

<MediaCard
  image="https://covers.openlibrary.org/b/id/12818862-M.jpg"
  title="The Master and Margarita"
  subtitle="Mikhail Bulgakov · 1967"
  description="A novel about the Devil's visit to Soviet Moscow. About cowardice, honesty, and immortality. One of the most quoted and important texts of 20th-century Russian literature."
/>

With `variant="float"` the article text flows around the picture. On a phone it goes below. Leave an empty line after the opening tag and before the closing one.

```html
<MediaCard variant="float" image="…" title="Thinking, Fast and Slow" subtitle="Daniel Kahneman">

The text that flows around the picture.

</MediaCard>
```

<MediaCard variant="float" image="https://covers.openlibrary.org/b/id/8739161-M.jpg" title="Thinking, Fast and Slow" subtitle="Daniel Kahneman">

The architecture of human cognition is governed by a fundamental duality: the interplay between immediate, heuristic-driven intuition and the deliberate, resource-intensive nature of logical analysis. This tension defines how we perceive external stimuli and construct our internal models of reality. While our primary cognitive mode operates through rapid, subconscious pattern recognition—the biological equivalent of an autopilot—it is precisely this efficiency that introduces systemic biases into our decision-making frameworks. Cognitive errors are not random failures but predictable ripples in the way our brains process complex information. By examining the mechanics of this internal friction, we can move beyond mere awareness and begin to implement robust mental scaffolds that safeguard our judgment against the invisible gravity of instinctual errors.

</MediaCard>

| Attribute | What it does |
| :--- | :--- |
| `image`, `title` | Required |
| `subtitle` | Author, year or role |
| `description` | Text of the default variant |
| `variant` | `aside` (default) or `float` |
| `ratio` | Crops the picture to a shape: `2/3` for books, `1/1` for portraits |

### YouTube (`YouTubeEmbed`)

Shows a poster and loads the player only after a click. `start="90"` starts at that second, `no-scale` keeps it to the column width.

`<YouTubeEmbed id="dQw4w9WgXcQ" title="Never Gonna Give You Up" />`

<YouTubeEmbed id="dQw4w9WgXcQ" title="Never Gonna Give You Up" />

For a plain link with an icon, take a name from [icones.js.org](https://icones.js.org/):

```html
<a href="https://youtu.be/dQw4w9WgXcQ"><span op75 i-simple-icons-youtube /> Watch on YouTube</a>
```

<a href="https://youtu.be/dQw4w9WgXcQ"><span op75 i-simple-icons-youtube /> Watch on YouTube</a>

### Post from X (`Tweet`)

Paste the text and signature from X's embed code. The card is static and loads nothing from X.

```html
<Tweet>
  <p lang="en" dir="ltr">Just setting up my twttr</p>&mdash; jack (@jack) <a href="https://twitter.com/jack/status/20">March 21, 2006</a>
</Tweet>
```

<Tweet>
  <p lang="en" dir="ltr">Just setting up my twttr</p>&mdash; jack (@jack) <a href="https://twitter.com/jack/status/20?ref_src=twsrc%5Etfw">March 21, 2006</a>
</Tweet>

---

## Code

Name the language after the backticks. Comments mark lines and disappear from the page: `// [!code highlight]`, `// [!code ++]` and `// [!code --]`.

```ts
function hello(name: string) {
  console.log(`Hello, ${name}!`) // [!code highlight]
}
```

```diff
  function hello(name: string) {
-   console.log(`Hi, ${name}!`)
+   console.log(`Hello, ${name}!`)
  }
```

### Copy button (`TextCopy`)

For a command or an address the reader will need. To copy something other than the visible text, add `text="…"`.

`<TextCopy>pnpm install</TextCopy>`

<TextCopy>pnpm install</TextCopy>

### ASCII art

Clicking the art copies it. The presets are `capybara` and `burger`; your own art goes between the markers.

````markdown
::: ascii capybara

:::
````

::: ascii capybara

:::

---

## Audio

Put the recording at `public/audio/<locale>/<slug>.m4a` (or `opus`, `ogg`, `mp3`, `wav`), run `pnpm process-audio` to store its length, and add one line:

```yaml
audio: true
```

The long form is for another path or a custom name. Only `url` is required:

```yaml
audio:
  url: /audio/en/my-article.m4a
  title: Audio version
  duration: "12:45"
  artist: Teslak
  sourceTextUpdatedAt: 2026-03-24 # the text as it was read
  downloadUrl: /audio/en/my-article.mp3
```

If the article is newer than `sourceTextUpdatedAt`, the player warns that the text has changed since the recording.

---

## Alerts

Use an alert for something a reader should not miss. One or two per article is usually enough.

By default, each alert has a pale wash of colour. Choose `NOTE`, `TIP`, `IMPORTANT`, `WARNING` or `CAUTION` to set the colour, icon and title. Start the message on the next line.

```markdown
> [!TIP]
> A practical suggestion.
```

> [!NOTE]
> Useful context that can be skipped.

> [!TIP]
> A practical suggestion.

> [!IMPORTANT]
> Something the rest of the text depends on.

> [!WARNING]
> A likely mistake or a non-obvious consequence.

> [!CAUTION]
> A risk of losing data or money.

### Other looks

For a different look, add its name after the type. All three looks work with any of the five types. Keep to one look per article.

```markdown
> [!NOTE gloss]
> Useful context that can be skipped.
```

| Look | What it is | Good for |
| :--- | :--- | :--- |
| `gloss` | An icon in the margin and coloured text, no title | A short remark |
| `rubric` | A small label that opens the first line | A single paragraph |
| `cartouche` | A thin frame with the title in its top line | Several paragraphs or a list |

> [!NOTE gloss]
> Gloss. On a phone there is no margin, so the icon stands inside the column and the text moves to the right of it.

> [!IMPORTANT rubric]
> Rubric. The file name becomes the address, and renaming a published file breaks every link to it.

> [!WARNING cartouche]
> Cartouche. No type makes a text private: anyone with the address can open it.
>
> The source stays in the repository.

---

## Links and sources

An ordinary Markdown link is enough: external ones open in a new tab. `<AppLink to="/photos">` adds the page's language to an internal address by itself: <AppLink to="/photos">Photos</AppLink>.

### Sources

Add `sources: true` and an empty block at the very end of the file:

```markdown
<!-- sources -->
<!-- /sources -->
```

Then run `pnpm sources`. It collects the external Markdown links of the text, fetches the page titles and fills the block. Run it again after every edit of the article: the build stops if the list is out of date.

The list at the end of this page is made this way. A link repeated in the text, like [Example Domain](https://example.com), appears in it once; [Wikipedia about REST](https://en.wikipedia.org/wiki/Representational_state_transfer) gets the title of its page.

---

## Notices

These appear by themselves and need no code in the text. The draft banner:

<PostNoticeBanner is-draft />

An article shown in a language it is not written in:

<PostNoticeBanner original-locale="ru" />

---

## Before publishing

1. Remove `+draft` from `type` and check `date`.
2. Write the `description`, and add an `image` if the link will be shared.
3. For a compound article, add a square `cover` and look at the entry in the list.
4. Run the commands for what you changed:

| Changed | Run |
| :--- | :--- |
| Pictures in `public/images/` | `pnpm images` |
| An article with `sources: true` | `pnpm sources` |
| Audio files | `pnpm process-audio` |
| Any text | `pnpm lint:md` for errors with line numbers |

5. Open the page with `pnpm dev` on a wide and a narrow screen, in light and dark.
6. Run `pnpm build`. It stops on broken links, stale sources and missing picture versions, and names the command to run.

<!-- sources -->

- [Example Domain](https://example.com)
- [Icônes — Icon Explorer](https://icones.js.org/)
- [YouTube](https://youtu.be/dQw4w9WgXcQ)
- [REST — Wikipedia](https://en.wikipedia.org/wiki/Representational_state_transfer)
<!-- /sources -->
