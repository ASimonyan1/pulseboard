import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { exportCSV, report } from '../src/domain.js'

const campaigns = JSON.parse(readFileSync(new URL('../public/campaigns.json', import.meta.url), 'utf8'))
const day = (date, spend = 200, clicks = 10, impressions = 100, conversions = 2, revenue = 500) => ({
  date,
  spend,
  clicks,
  impressions,
  conversions,
  revenue,
})

test('fixture covers 60 consecutive days per campaign and respects daily budgets', () => {
  assert.equal(campaigns.length, 8)
  assert.equal(new Set(campaigns.map((c) => c.id)).size, 8)
  for (const campaign of campaigns) {
    assert.equal(campaign.days.length, 60)
    campaign.days.forEach((row, i) => {
      assert.equal(row.date, new Date(Date.UTC(2026, 9, 2 + i)).toISOString().slice(0, 10))
      assert.ok(row.spend <= campaign.budget)
      assert.ok(row.conversions <= row.clicks && row.clicks <= row.impressions)
      assert.equal(row.revenue === 0, row.conversions === 0)
    })
  }
})

for (const [period, start, previousStart] of [
  [7, '2026-11-24', '2026-11-17'],
  [14, '2026-11-17', '2026-11-03'],
  [30, '2026-11-01', '2026-10-02'],
]) {
  test(period + ' days and the preceding window have aligned rows and totals', () => {
    const { current, previous, series, previousSeries, rows } = report(campaigns, period)
    assert.equal(series.length, period)
    assert.equal(previousSeries.length, period)
    assert.equal(series[0].date, start)
    assert.equal(series.at(-1).date, '2026-11-30')
    assert.equal(previousSeries[0].date, previousStart)
    assert.equal(Date.parse(start) - Date.parse(previousSeries.at(-1).date), 86_400_000)
    for (const field of ['spend', 'clicks', 'impressions', 'conversions', 'revenue']) {
      assert.equal(
        current[field],
        rows.reduce((sum, r) => sum + r.current[field], 0),
      )
      assert.equal(
        previous[field],
        rows.reduce((sum, r) => sum + r.previous[field], 0),
      )
    }
  })
}

test('default period includes historical spend of a campaign now on pause', () => {
  const { current, rows } = report(campaigns)
  assert.equal(current.spend, 1_618_130)
  assert.equal(current.conversions, 1576)
  assert.ok(rows.find((r) => r.status === 'paused').current.spend > 0)
  assert.equal(report(campaigns, 7).rows.find((r) => r.status === 'paused').current.spend, 0)
})

test('ratios use aggregate denominators rather than averages of individual rates', () => {
  const { current } = report([
    { days: [day('2026-11-30')] },
    { days: [day('2026-11-30', 300, 30, 900, 3, 1500)] },
  ])
  assert.equal(current.ctr, 4)
  assert.equal(current.cpa, 100)
  assert.equal(current.roas, 4)
})

test('sparse and unordered data stays aligned across the leap day without mutation', () => {
  const data = Object.freeze([day('2024-03-01'), day('2024-02-28')])
  const { rows, series } = report([{ days: data }, { days: [day('2024-02-28')] }], 7)
  assert.deepEqual(
    series.slice(-3).map((d) => d.spend),
    [400, 0, 200],
  )
  assert.equal(series.at(-2).date, '2024-02-29')
  assert.equal(rows[1].current.spend, 200)
})

test('a zero metric is distinct from an undefined rate', () => {
  const { current, previous } = report([{ days: [day('2026-11-30', 20, 0, 100, 0, 0)] }])
  assert.equal(current.ctr, 0)
  assert.equal(current.roas, 0)
  assert.equal(current.cpa, null)
  assert.equal(previous.ctr, null)
  assert.equal(previous.roas, null)
  assert.deepEqual(report([]).series, [])
})

test('rejects invalid periods, duplicate days and corrupted counters', () => {
  assert.throws(() => report(campaigns, 29), RangeError)
  const valid = day('2026-11-01')
  for (const days of [
    [day('2026-11-31')],
    [valid, valid],
    [day(valid.date, -1)],
    [day(valid.date, '1')],
  ]) {
    assert.throws(() => report([{ days }]), RangeError)
  }
})

test('CSV preserves Cyrillic and decimal commas without writing null or Infinity', () => {
  const { rows } = report(campaigns, 7)
  const csv = exportCSV(rows)
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes('Кроссовки для бега'))
  assert.match(csv, /;\d+,\d+/)
  assert.doesNotMatch(csv, /undefined|null|Infinity|NaN/)
  assert.equal(csv.trimEnd().split('\r\n').length, 9)
})

test('CSV quotes delimiters and neutralizes formulas even after invisible characters', () => {
  const [row] = report(campaigns).rows
  for (const prefix of ['=', '+', '-', '@', '  =', '\t=', '\u200B@', '＝']) {
    const name = prefix + 'SUM(1;2)\r\n"тест"'
    const lines = exportCSV([{ ...row, name }])
      .trimEnd()
      .split('\r\n')
    assert.equal(lines.length, 2)
    assert.ok(lines[1].startsWith('"c01";"\''))
    assert.ok(lines[1].includes('SUM(1;2) ""тест"""'))
  }
})
