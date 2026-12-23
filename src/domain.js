const counters = ['spend', 'clicks', 'impressions', 'conversions', 'revenue']
const dayMs = 86_400_000

// Ratios must be computed from totals, never averaged across campaigns or days.
function totals(items) {
  const sum = { spend: 0, clicks: 0, impressions: 0, conversions: 0, revenue: 0 }
  for (const item of items) {
    for (const key of counters) sum[key] += item[key]
  }
  const { spend, clicks, impressions, conversions, revenue } = sum
  return {
    ...sum,
    cpa: conversions ? spend / conversions : null,
    ctr: impressions ? (100 * clicks) / impressions : null,
    roas: spend ? revenue / spend : null,
  }
}

function indexDays(days) {
  const byDate = new Map()
  for (const day of days) {
    const time = Date.parse(day.date + 'T00:00:00Z')
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== day.date)
      throw new RangeError('Некорректная дата отчёта')
    if (byDate.has(time)) throw new RangeError('Данные за один день повторяются')
    if (counters.some((key) => !Number.isSafeInteger(day[key]) || day[key] < 0))
      throw new RangeError('Ожидаются целые неотрицательные показатели')
    byDate.set(time, day)
  }
  return byDate
}

export function report(campaigns, period = 30) {
  if (![7, 14, 30].includes(period)) throw new RangeError('Выберите 7, 14 или 30 дней')
  const indexes = campaigns.map((c) => indexDays(c.days))
  // Align every campaign to the same calendar, even if a day is missing.
  const end = Math.max(...indexes.flatMap((index) => [...index.keys()]))
  const dates = Number.isFinite(end)
    ? Array.from({ length: 2 * period }, (_, i) => end - (2 * period - i - 1) * dayMs)
    : []
  const previous = dates.slice(0, period)
  const current = dates.slice(period)
  const daily = (times) =>
    times.map((time) => ({
      date: new Date(time).toISOString().slice(0, 10),
      ...totals(indexes.map((index) => index.get(time)).filter(Boolean)),
    }))
  const series = daily(current)
  const previousSeries = daily(previous)
  const rows = campaigns.map(({ id, name, channel, status, budget }, i) => {
    const sum = (times) => totals(times.map((time) => indexes[i].get(time)).filter(Boolean))
    return { id, name, channel, status, budget, current: sum(current), previous: sum(previous) }
  })
  return { current: totals(series), previous: totals(previousSeries), series, previousSeries, rows }
}

function cell(value) {
  if (value == null) return ''
  if (typeof value === 'number')
    return value.toLocaleString('ru-RU', {
      useGrouping: false,
      maximumFractionDigits: 2,
    })
  const text = String(value).replace(/[\r\n\t]+/g, ' ')
  // Quoting alone does not stop spreadsheets from evaluating formula-like text.
  const prefix = /^[\s\p{Cf}]*[=+@＝＋－＠-]/u.test(text) ? "'" : ''
  return '"' + prefix + text.replaceAll('"', '""') + '"'
}

// UTF-8 BOM, semicolon separator and decimal commas for Russian spreadsheets.
export function exportCSV(rows) {
  const header = [
    'ID',
    'Кампания',
    'Канал',
    'Статус',
    'Лимит в день, ₽',
    'Расход, ₽',
    'Показы',
    'Клики',
    'CTR, %',
    'Конверсии',
    'CPA, ₽',
    'Выручка, ₽',
    'ROAS, ×',
  ]
  const data = rows.map(({ id, name, channel, status, budget, current: m }) => [
    id,
    name,
    channel,
    status === 'paused' ? 'На паузе' : 'Активна',
    budget,
    m.spend,
    m.impressions,
    m.clicks,
    m.ctr,
    m.conversions,
    m.cpa,
    m.revenue,
    m.roas,
  ])
  return '\uFEFF' + [header, ...data].map((line) => line.map(cell).join(';')).join('\r\n') + '\r\n'
}
