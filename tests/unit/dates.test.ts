// Date display (src/utils/dates.ts) keeps the authored calendar date in any time zone.
import assert from 'node:assert/strict'
import process from 'node:process'
import { it } from 'node:test'
import { articleSchema } from '../../src/utils/content-schema.ts'
import { formatDate } from '../../src/utils/dates.ts'

// Node re-reads TZ on assignment, so one process can walk several zones.
const zones = ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Europe/Moscow']

function inZone<T>(zone: string, run: () => T): T {
  const previous = process.env.TZ
  process.env.TZ = zone
  try {
    return run()
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
}

const schemaDate = (value: string) =>
  articleSchema.parse({ title: 't', lang: 'en', date: value }).date as Date

it('the authored calendar date survives every time zone, schema Date or string', () => {
  for (const zone of zones) {
    inZone(zone, () => {
      for (const [input, label] of [
        ['2026-01-01', 'Jan 1'],
        ['2025-12-31', 'Dec 31'],
        ['2026-03-08T00:00:00Z', 'Mar 8'],
        ['2026-11-01T23:30:00Z', 'Nov 1'],
      ] as const) {
        const date = schemaDate(input)
        assert.equal(formatDate(date, true, 'en'), label, `${zone}: Date ${input}`)
        assert.equal(formatDate(input, true, 'en'), label, `${zone}: string ${input}`)
        // The browser search gets the ISO string of the schema Date.
        assert.equal(formatDate(date.toISOString(), true, 'en'), label, `${zone}: ISO ${input}`)
      }
    })
  }
})
