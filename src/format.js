const integer = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })
export const fmt = (n, metric = '') =>
  n == null
    ? '—'
    : ['revenue', 'spend', 'cpa', 'budget'].includes(metric)
      ? integer.format(n) + ' ₽'
      : metric === 'roas'
        ? decimal.format(n) + '×'
        : metric === 'ctr'
          ? decimal.format(n) + '%'
          : integer.format(n)
export const rub = (n) => fmt(n, 'spend')
export const channels = ['Поиск', 'РСЯ', 'Ретаргетинг']
export const rangeLabel = (days) => 31 - days + '–30 ноября 2026'
export const channelColors = ['#6745ee', '#18b8a4', '#ffa92f']
export const metrics = {
  spend: 'Расходы',
  clicks: 'Клики',
  conversions: 'Конверсии',
  revenue: 'Выручка',
}
