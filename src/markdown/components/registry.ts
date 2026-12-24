/**
 * Every custom tag the Markdown content may use, by the lower-case name
 * rehype-raw gives it. Adding a tag means adding its module here; the tests
 * derive the "no raw custom tag survives" check from this list.
 */
import type { MarkdownComponent } from '../component.ts'
import { appLink } from './app-link.ts'
import { articleLinks } from './article-links.ts'
import { asciiArt } from './ascii-art.ts'
import { lightningGlow } from './lightning-glow.ts'
import { mediaCard } from './media-card.ts'
import { nowEntry } from './now-entry.ts'
import { photoShowcase } from './photo-showcase.ts'
import { popover } from './popover.ts'
import { postNoticeBanner } from './post-notice-banner.ts'
import { textCopy } from './text-copy.ts'
import { translationStats } from './translation-stats.ts'
import { tweet } from './tweet.ts'
import { youtubeEmbed } from './youtube-embed.ts'

export const components: readonly MarkdownComponent[] = [
  translationStats,
  articleLinks,
  youtubeEmbed,
  tweet,
  appLink,
  textCopy,
  popover,
  mediaCard,
  postNoticeBanner,
  asciiArt,
  photoShowcase,
  lightningGlow,
  nowEntry,
]

export const componentsByTag: ReadonlyMap<string, MarkdownComponent> = new Map(
  components.map((component) => [component.tag, component]),
)
