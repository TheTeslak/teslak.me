/**
 * Audio metadata for article voiceovers.
 *
 * Scans `src/content/articles/<locale>/*.md` for `audio: true` (or an explicit
 * `audio` object), finds `public/audio/<locale>/<slug>.*` in priority order
 * (m4a → opus → ogg → mp3 → wav), reads its duration with
 * `music-metadata` and writes `data/audio-metadata.json`. The page and the
 * feeds read that cache (src/utils/article-audio.ts), so the build never parses
 * audio files.
 *
 * Usage: pnpm process-audio
 */
import type { AudioMetadataEntry } from '../src/utils/article-audio.ts'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { parseFile } from 'music-metadata'
import { supportedLocales } from '../src/locales/config.ts'
import { AUDIO_EXTENSIONS, AUDIO_METADATA_PATH } from '../src/utils/article-audio.ts'
import { parseFrontmatter } from '../src/utils/frontmatter.ts'

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60

  if (hours > 0)
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

async function main() {
  const root = resolve(import.meta.dirname, '..')
  const metadata: Record<string, AudioMetadataEntry> = {}
  let found = 0
  let warnings = 0

  for (const locale of supportedLocales) {
    const contentDir = resolve(root, `src/content/articles/${locale}`)
    if (!existsSync(contentDir)) continue

    for (const file of readdirSync(contentDir).sort()) {
      if (!file.endsWith('.md')) continue

      const slug = file.replace(/\.md$/, '')
      const { data } = parseFrontmatter(readFileSync(resolve(contentDir, file), 'utf-8'))

      const hasAudioShortcut = data.audio === true
      const hasAudioObject =
        data.audio && typeof data.audio === 'object' && !Array.isArray(data.audio)
      if (!hasAudioShortcut && !hasAudioObject) continue

      const audioDir = resolve(root, `public/audio/${locale}`)
      const ext = AUDIO_EXTENSIONS.find((candidate) =>
        existsSync(resolve(audioDir, `${slug}.${candidate}`)),
      )
      if (!ext) {
        console.warn(
          `⚠ ${locale}/${slug}: audio enabled but no file found in public/audio/${locale}/`,
        )
        warnings++
        continue
      }

      try {
        const parsed = await parseFile(resolve(audioDir, `${slug}.${ext}`))
        const durationSeconds = parsed.format.duration || 0
        const key = `${locale}/${slug}`

        metadata[key] = {
          url: `/audio/${locale}/${slug}.${ext}`,
          duration: formatDuration(durationSeconds),
          durationSeconds: Math.round(durationSeconds * 10) / 10,
          format: ext,
        }

        found++
        console.log(`✓ ${key}: ${metadata[key].duration} (${metadata[key].format})`)
      } catch (error) {
        console.error(`✗ ${locale}/${slug}: failed to parse audio —`, error)
        warnings++
      }
    }
  }

  const outputPath = resolve(root, AUDIO_METADATA_PATH)
  await mkdir(resolve(outputPath, '..'), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(metadata, null, 2)}\n`)

  console.log(`\nDone: ${found} audio file(s) processed, ${warnings} warning(s).`)
  console.log(`Cache written to ${AUDIO_METADATA_PATH}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
