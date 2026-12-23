<script setup>
import { computed, onMounted, onUnmounted, ref, useId, watch } from 'vue'

const props = defineProps({
  series: { type: Array, required: true },
  previous: { type: Array, required: true },
  metric: { type: String, required: true },
})

const title = computed(
  () =>
    ({
      spend: 'Расходы',
      conversions: 'Конверсии',
      clicks: 'Клики',
      revenue: 'Выручка',
    })[props.metric],
)
const currency = computed(() => ['spend', 'revenue'].includes(props.metric))
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const date = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function format(value, compact = false) {
  let unit = ''
  if (compact) {
    for (const [divisor, suffix] of [
      [1e9, 'млрд'],
      [1e6, 'млн'],
      [1e3, 'тыс.'],
    ]) {
      if (value >= divisor) {
        unit = ' ' + suffix
        value /= divisor
        break
      }
    }
  }
  return number.format(value) + unit + (currency.value ? ' ₽' : '')
}

const root = ref(null)
const gradient = useId()
const reveal = useId()
const width = ref(640)
const height = ref(235)
const compact = computed(() => width.value < 450)
const last = computed(() => props.series.length - 1)
const cursor = ref(null)
const active = computed(() => cursor.value !== null && last.value >= 0)
const index = computed(() => cursor.value ?? last.value)
const revision = computed(() => [props.metric, props.series[0]?.date, last.value].join('-'))
watch(revision, clear)

// Keep a zero baseline and choose readable tick intervals for both periods.
const ticks = computed(() => {
  const maximum = Math.max(1, ...[...props.series, ...props.previous].map((row) => row[props.metric]))
  const count = compact.value ? 3 : 4
  const raw = maximum / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step =
    [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 9, 10]
      .map((factor) => factor * magnitude)
      .find((value) => value >= raw && Number.isInteger(value * 100)) ?? Math.ceil(raw)
  const interval = currency.value ? step : Math.ceil(step)
  return Array.from({ length: count + 1 }, (_, i) => interval * i)
})

const plot = computed(() => {
  const left = Math.max(...ticks.value.map((value) => format(value, true).length)) * 6.4 + 13
  const right = width.value - 25
  const bottom = height.value - 30
  const top = 10
  const maximum = ticks.value[ticks.value.length - 1]
  return {
    left,
    right,
    bottom,
    top,
    x: (i) => left + (i * (right - left)) / Math.max(1, last.value),
    y: (value) => bottom - (value * (bottom - top)) / maximum,
  }
})

const days = computed(() => {
  const room = Math.floor((plot.value.right - plot.value.left) / 68) + 1
  const count = Math.min(last.value + 1, Math.max(2, room))
  return Array.from({ length: count }, (_, i) => {
    const position = Math.round((i * last.value) / Math.max(count - 1, 1))
    return { position, label: date.format(new Date(props.series[position].date)) }
  })
})

// Monotone cubic interpolation on evenly spaced days. A change of direction
// flattens the tangent so a curve never invents a peak between observations.
function curve(rows) {
  if (!rows.length) return ''
  const { x, y } = plot.value
  const values = rows.map((row) => y(row[props.metric]))
  const delta = values.slice(1).map((value, i) => value - values[i])
  const tangent = values.map((_, i) => {
    if (i === 0) return delta[0]
    if (i === values.length - 1) return delta[i - 1]
    const a = delta[i - 1],
      b = delta[i]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  const third = (x(1) - x(0)) / 3
  let path = 'M' + x(0) + ' ' + values[0]
  for (let i = 1; i < values.length; i++) {
    path +=
      ' C' +
      [
        x(i - 1) + third,
        values[i - 1] + tangent[i - 1] / 3,
        x(i) - third,
        values[i] - tangent[i] / 3,
        x(i),
        values[i],
      ].join(' ')
  }
  return path
}

const primary = computed(() => curve(props.series))
const secondary = computed(() => curve(props.previous))
const area = computed(() => primary.value + ' V' + plot.value.bottom + ' H' + plot.value.left + ' Z')

const point = computed(() => {
  const current = props.series[index.value]
  const previous = props.previous[index.value]
  if (!current || !previous) return null
  const rows = [current, previous].map((row) => ({
    day: date.format(new Date(row.date)),
    full: fullDate.format(new Date(row.date)),
    value: format(row[props.metric]),
    y: plot.value.y(row[props.metric]),
  }))
  const x = plot.value.x(index.value)
  const w = Math.min(187, Math.floor(width.value / 2) - 12)
  const left = x < width.value / 2 ? x + 11 : x - w - 11
  const middle = (rows[0].y + rows[1].y) / 2
  return {
    rows,
    x,
    description: rows.map((row) => row.full + ', ' + row.value).join('. Предыдущий период — '),
    style: {
      left: left + 'px',
      width: w + 'px',
      top: Math.max(2, Math.min(middle - 45, plot.value.bottom - 97)) + 'px',
    },
  }
})

function clear() {
  cursor.value = null
}

function follow(event) {
  if (last.value < 0) return
  const bounds = root.value.getBoundingClientRect()
  const x = ((event.clientX - bounds.left) * width.value) / bounds.width
  const ratio = (x - plot.value.left) / (plot.value.right - plot.value.left)
  cursor.value = Math.max(0, Math.min(last.value, Math.round(ratio * last.value)))
}

function navigate(event) {
  const keys = {
    Home: 0,
    End: last.value,
    ArrowLeft: index.value - 1,
    ArrowDown: index.value - 1,
    ArrowRight: index.value + 1,
    ArrowUp: index.value + 1,
  }
  if (event.key === 'Escape') return clear()
  if (!Object.hasOwn(keys, event.key)) return
  event.preventDefault()
  cursor.value = Math.max(0, Math.min(last.value, keys[event.key]))
}

function outside(event) {
  if (!root.value.contains(event.target)) clear()
}

let observer
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (!entry.contentRect.width) return
    width.value = Math.round(entry.contentRect.width)
    height.value = Math.round(entry.contentRect.height)
  })
  observer.observe(root.value)
  document.addEventListener('pointerdown', outside)
})
onUnmounted(() => {
  observer?.disconnect()
  document.removeEventListener('pointerdown', outside)
})
</script>

<template>
  <div
    ref="root"
    class="trend"
    :class="{ 'trend--compact': compact }"
    :role="point ? 'slider' : 'status'"
    :tabindex="point ? 0 : -1"
    :aria-label="title + ' по дням. Стрелки переключают даты'"
    :aria-valuemin="1"
    :aria-valuemax="series.length"
    :aria-valuenow="index + 1"
    :aria-valuetext="point?.description"
    @focus="cursor ??= last"
    @blur="clear"
    @keydown="navigate"
    @pointerdown="follow"
    @pointermove="follow"
    @pointerleave="
      (event) => {
        if (event.pointerType === 'mouse') clear()
      }
    "
    @pointercancel="clear"
  >
    <template v-if="point">
      <svg :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
        <defs>
          <linearGradient :id="gradient" x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="#6745ee" stop-opacity=".19" />
            <stop offset="1" stop-color="#6745ee" stop-opacity=".015" />
          </linearGradient>
          <clipPath :id="reveal">
            <rect :key="revision" class="trend__wipe" :width="width" :height="height" />
          </clipPath>
        </defs>
        <g v-for="tick in ticks" :key="tick" :transform="`translate(0 ${plot.y(tick)})`">
          <line
            :x1="plot.left"
            :x2="plot.right"
            stroke="#e8e9f3"
            :stroke-dasharray="tick ? '3 4' : 'none'"
          />
          <text :x="plot.left - 10" y="4" text-anchor="end">{{ format(tick, true) }}</text>
        </g>
        <text
          v-for="day in days"
          :key="day.position"
          :x="plot.x(day.position)"
          :y="height - 6"
          text-anchor="middle"
        >
          {{ day.label }}
        </text>
        <g :clip-path="`url(#${reveal})`" stroke-linecap="round" stroke-linejoin="round">
          <path :d="area" :fill="`url(#${gradient})`" />
          <path :d="secondary" fill="none" stroke="#a6a6c1" stroke-width="2" stroke-dasharray="5 6" />
          <path :d="primary" fill="none" stroke="#6745ee" stroke-width="2.8" />
        </g>
        <g v-if="active">
          <line
            :x1="point.x"
            :x2="point.x"
            :y1="plot.top"
            :y2="plot.bottom"
            stroke="#9280e1"
            stroke-dasharray="3 3"
          />
          <circle
            :cx="point.x"
            :cy="point.rows[1].y"
            r="4.5"
            stroke="white"
            stroke-width="2"
            fill="#a6a6c1"
          />
          <circle :cx="point.x" :cy="point.rows[0].y" r="9" fill="#6745ee" opacity=".16" />
          <circle
            :cx="point.x"
            :cy="point.rows[0].y"
            r="5"
            stroke="white"
            stroke-width="2"
            fill="#6745ee"
          />
        </g>
      </svg>
      <div v-if="active" class="trend__tooltip" :style="point.style" aria-hidden="true">
        <strong>{{ title }}</strong>
        <div v-for="row in point.rows" :key="row.full" class="trend__entry">
          <span>{{ row.day }}</span>
          <b>{{ row.value }}</b>
        </div>
      </div>
    </template>
    <span v-else>Нет данных за этот период</span>
  </div>
</template>

<style lang="scss" scoped>
.trend {
  position: relative;
  width: 100%;
  min-width: 0;
  height: 235px;
  color: #71718d;
  cursor: crosshair;
  touch-action: pan-y;
  user-select: none;
  font-variant-numeric: tabular-nums;

  &:focus-visible {
    outline: 2px solid #6745ee;
    outline-offset: 3px;
    border-radius: 6px;
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  text {
    fill: currentColor;
    font-size: 11.5px;
    font-weight: 500;
  }
  &--compact {
    height: 192px;
    text {
      font-size: 10.5px;
    }
  }

  &__tooltip {
    position: absolute;
    box-sizing: border-box;
    padding: 11px 12px;
    border-radius: 12px;
    border: 1px solid #e8e8f3;
    background: white;
    box-shadow:
      0 6px 25px #21145a17,
      0 2px 6px #21145a08;
    color: #25233c;
    font-size: 12px;
    line-height: 1.35;
    pointer-events: none;
  }

  &__entry {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 1px 5px;
    margin-top: 7px;
    span {
      color: #696780;
    }
    span::before {
      content: '';
      display: inline-block;
      width: 7px;
      height: 7px;
      margin-right: 5px;
      border-radius: 50%;
      background: #6745ee;
    }
    &:last-child span::before {
      background: #a6a6c1;
    }
    b {
      margin-left: auto;
    }
  }

  &--compact &__tooltip {
    padding: 9px;
    font-size: 11px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .trend__wipe {
    animation: reveal 0.52s cubic-bezier(0.18, 0.72, 0.29, 1);
  }
  .trend__tooltip {
    animation: appear 0.13s ease-out;
  }
}
@keyframes reveal {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(3px);
  }
}
</style>
