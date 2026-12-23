<script setup>
import { computed } from 'vue'
import { useStore } from 'vuex'
import {
  Wallet,
  MousePointer2,
  Goal,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
} from '@lucide/vue'
import TrendChart from './components/TrendChart.vue'
import { channels, channelColors, fmt, metrics, rub } from './format.js'
import Campaigns from './Campaigns.vue'
defineEmits(['notice'])
const store = useStore(),
  report = computed(() => store.getters.report)
const icons = [Wallet, MousePointer2, Goal, TrendingUp]
const colors = ['#6745ee', '#2686ec', '#14a38b', '#f38a32']
function spark(key) {
  const values = report.value.series.map((d) => d[key])
  const max = Math.max(...values),
    min = Math.min(...values)
  return values
    .map((n, i) =>
      [(i / (values.length - 1)) * 106, 33 - ((n - min) / (max - min || 1)) * 28].join(','),
    )
    .join(' ')
}
function rate(k) {
  const { previous, current } = report.value
  return previous[k] ? (current[k] / previous[k] - 1) * 100 : null
}
const segments = computed(() => {
  let offset = 0
  return channels.map((name, i) => {
    const amount = report.value.rows
      .filter((r) => r.channel === name)
      .reduce((sum, r) => sum + r.current.spend, 0)
    const fraction = (amount / (report.value.current.spend || 1)) * 100
    const shown = (Math.round(10 * (offset + fraction)) - Math.round(10 * offset)) / 10
    const seg = { name, color: channelColors[i], amount, fraction, offset, shown }
    offset += fraction
    return seg
  })
})
const legend = computed(() => {
  const label = (series) =>
    series[0].date.slice(-2) +
    '–' +
    series.at(-1).date.slice(-2) +
    (series[0].date.slice(5, 7) === '11' ? ' ноя' : ' окт')
  return [label(report.value.series), label(report.value.previousSeries)]
})
</script>
<template>
  <section class="summary" aria-label="Выберите показатель для графика">
    <button
      v-for="(key, i) in Object.keys(metrics)"
      :key="key"
      class="card kpi"
      :aria-pressed="store.state.metric === key"
      :style="{ '--accent': colors[i] }"
      @click="store.commit('metric', key)"
    >
      <span class="kpi-top"
        ><i><component :is="icons[i]" :size="17" /></i>{{ metrics[key] }}</span
      >
      <strong>{{ fmt(report.current[key], key) }}</strong>
      <div class="foot">
        <span v-if="rate(key) != null" class="delta" :class="{ negative: rate(key) < 0 }"
          ><span class="sr">{{ rate(key) >= 0 ? 'Рост' : 'Снижение' }}</span
          ><component :is="rate(key) >= 0 ? ArrowUpRight : ArrowDownRight" :size="14" />{{
            Math.abs(rate(key)).toLocaleString('ru-RU', { maximumFractionDigits: 1 })
          }}%</span
        >
        <svg aria-hidden="true" viewBox="0 0 106 40" preserveAspectRatio="none">
          <defs>
            <linearGradient :id="'fade' + i" x1="0" x2="0" y1="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".2" />
              <stop offset="1" stop-color="currentColor" stop-opacity="0" />
            </linearGradient>
          </defs>
          <polygon :points="'0,40 ' + spark(key) + ' 106,40'" :fill="'url(#fade' + i + ')'" />
          <polyline
            :points="spark(key)"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
          />
        </svg>
      </div>
    </button>
  </section>
  <div class="graphs">
    <section class="card trendbox">
      <div class="titlebar">
        <h2>{{ metrics[store.state.metric] }} по дням</h2>
        <div class="legend">
          <span>{{ legend[0] }}</span
          ><span>{{ legend[1] }}</span>
        </div>
      </div>
      <TrendChart
        :series="report.series"
        :previous="report.previousSeries"
        :metric="store.state.metric"
      />
    </section>
    <section class="card distribution">
      <h2>Расходы по каналам</h2>
      <div class="distribution-body">
        <div class="donut">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle
              v-for="s in segments"
              :key="s.name"
              fill="none"
              :stroke="s.color"
              r="52"
              cx="60"
              cy="60"
              stroke-width="14"
              pathLength="100"
              :stroke-dasharray="Math.max(0, s.fraction - 0.8) + ' 100'"
              :stroke-dashoffset="-s.offset"
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div>
            <small>Всего</small><strong>{{ rub(report.current.spend) }}</strong>
          </div>
        </div>
        <div class="channels">
          <RouterLink
            v-for="s in segments"
            :key="s.name"
            :to="{ path: '/campaigns', query: { channel: s.name } }"
            :title="s.name + ' · ' + rub(s.amount)"
          >
            <i class="dot" :style="{ background: s.color }" /><span>{{ s.name }}</span
            ><b>{{ s.shown.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) }}%</b
            ><ArrowRight :size="13" />
          </RouterLink>
        </div>
      </div>
    </section>
  </div>
  <Campaigns compact @notice="$emit('notice', $event)" />
</template>
