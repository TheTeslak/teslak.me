/**
 * The article voiceover, resolved once for the page (ArticlePage.astro) and
 * the feeds (scripts/rss.ts), so both agree:
 *
 * - `audio: true` takes the cached entry from `data/audio-metadata.json`
 *   (written by `pnpm process-audio`), else the first of
 *   `public/audio/<locale>/<slug>.{m4a,opus,ogg,mp3,wav}`;
 * - an explicit `audio: { url, … }` gets the cached duration when it has none.
 *
 * Plain Node (relative imports, `node:fs`): it runs outside Vite too.
 */
import type { ArticleFrontmatter } from './content-schema.ts'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** The object form of the `audio` frontmatter, as the schema validates it. */
type AudioFrontmatter = Exclude<ArticleFrontmatter['audio'], boolean | undefined>

/** Lookup order for `audio: true`, first match wins. */
export const AUDIO_EXTENSIONS = ['m4a', 'opus', 'ogg', 'mp3', 'wav'] as const

export interface AudioMetadataEntry {
  url: string
  duration: string
  durationSeconds: number
  format: string
}

export interface ArticleAudio {
  url: string
  /** `m:ss` / `h:mm:ss`, as the player displays it. */
  duration?: string
  durationSeconds?: number
  title?: string
  artist?: string
  downloadUrl?: string
  sourceTextUpdatedAt?: string
}

export const AUDIO_METADATA_PATH = 'data/audio-metadata.json'

let metadataCache: Record<string, AudioMetadataEntry> | undefined

function audioMetadata(): Record<string, AudioMetadataEntry> {
  if (metadataCache) return metadataCache
  const path = resolve(AUDIO_METADATA_PATH)
  metadataCache = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
  return metadataCache!
}

/** `"3:25"` / `"1:02:03"` / `205` → seconds; anything else → undefined. */
export function durationToSeconds(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : undefined
  if (typeof value !== 'string' || !/^\d+(?::\d{1,2}){0,2}$/.test(value.trim())) return undefined
  const seconds = value
    .trim()
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0)
  return seconds > 0 ? seconds : undefined
}

export function resolveAudioFile(locale: string, slug: string): string | undefined {
  for (const ext of AUDIO_EXTENSIONS) {
    const url = `/audio/${locale}/${slug}.${ext}`
    if (existsSync(resolve(`public${url}`))) return url
  }
  return undefined
}

export function resolveArticleAudio(
  value: unknown,
  locale: string,
  slug: string,
  warn: (message: string) => void = console.warn,
): ArticleAudio | undefined {
  if (value == null || value === false) return undefined
  const cached = audioMetadata()[`${locale}/${slug}`]
  let audio: Partial<AudioFrontmatter>
  if (value === true) {
    const url = cached?.url ?? resolveAudioFile(locale, slug)
    if (!url) {
      warn(
        `"audio: true" but no audio file found under public/audio/${locale}/. Run "pnpm process-audio".`,
      )
      return undefined
    }
    audio = { url }
  } else if (typeof value === 'object' && !Array.isArray(value)) {
    audio = value as Partial<AudioFrontmatter>
  } else {
    warn('"audio" should be "true" or an object with a "url" field.')
    return undefined
  }
  if (typeof audio.url !== 'string' || !audio.url.trim()) return undefined
  // The page's CSP allows media from this origin only, so the player would fail.
  if (/^(?:https?:)?\/\//i.test(audio.url.trim()))
    warn(`"audio.url" should be a local path under /audio/, not "${audio.url}".`)

  const duration =
    audio.duration != null && audio.duration !== '' ? String(audio.duration) : cached?.duration
  const sourceTextUpdatedAt = audio.sourceTextUpdatedAt
    ? new Date(audio.sourceTextUpdatedAt)
    : undefined
  return {
    url: audio.url,
    duration,
    durationSeconds: durationToSeconds(audio.duration) ?? cached?.durationSeconds,
    title: audio.title,
    artist: audio.artist,
    downloadUrl: audio.downloadUrl,
    sourceTextUpdatedAt:
      sourceTextUpdatedAt && !Number.isNaN(sourceTextUpdatedAt.getTime())
        ? sourceTextUpdatedAt.toISOString()
        : undefined,
  }
}
