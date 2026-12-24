import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'

const FRONTMATTER = '---\ntitle: T\ndate: 2026-01-01\nlang: en\n---\n\n'

test('lint:md reports errors, suggestions and warnings at their source lines', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lint-md-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  function file(name: string, body: string) {
    const path = join(dir, name)
    writeFileSync(path, FRONTMATTER + body)
    return path
  }

  const files = [
    file('bad.md', 'Intro\n\n<PhotoShowcse ids="x" />\n'),
    file(
      'images.md',
      '![](/a.png)\n\n<img src="/b.png">\n\n<img src="/c.png" alt="">\n\n<Nope />\n',
    ),
    file('block.md', 'Intro\n\n<YouTubeEmbed id="x" title="t" /> and text\n'),
    file(
      'sources.md',
      '[a](https://a.test/)\n\n<!-- sources -->\n- [A](https://a.test/)\n- [B](https://b.test/)\n<!-- /sources -->\n',
    ),
  ]
  const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/lint-md.ts', ...files], {
    encoding: 'utf8',
  })
  assert.equal(status, 1, stderr || stdout)
  assert.match(stdout, /bad\.md:9:1\s+error.*<PhotoShowcse>.*<photoshowcase>/)
  assert.match(stdout, /images\.md:7:1\s+warning/)
  assert.match(stdout, /images\.md:9:1\s+warning/)
  assert.doesNotMatch(stdout, /images\.md:11:/, 'alt="" is a decorative image')
  assert.match(stdout, /images\.md:13:1\s+error.*<Nope>/)
  assert.match(stdout, /block\.md:9:1\s+error.*<div> inside a paragraph/)
  assert.match(stdout, /sources\.md:\d+:1\s+error.*b\.test.*is not referenced/)
  assert.doesNotMatch(stdout, /a\.test/)
  assert.match(stdout, /4 error\(s\),\s+2 warning\(s\)/)
})
