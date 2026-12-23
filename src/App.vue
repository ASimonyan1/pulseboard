<script setup>
import { ref, computed, watch } from 'vue'
import { useStore } from 'vuex'
import { useRoute } from 'vue-router'
import {
  LayoutDashboard,
  Megaphone,
  Zap,
  History,
  CodeXml,
  CalendarDays,
  ChevronDown,
  Download,
  RotateCcw,
  TriangleAlert,
  Mountain,
  Database,
  X,
} from '@lucide/vue'
import { rangeLabel } from './format.js'
import { exportCSV } from './domain.js'
const store = useStore(),
  route = useRoute(),
  s = store.state
const routes = [
  ['/', LayoutDashboard, 'Обзор'],
  ['/campaigns', Megaphone, 'Кампании'],
  ['/rules', Zap, 'Автоправила'],
  ['/history', History, 'История'],
]
store.dispatch('load')
const period = computed({ get: () => s.period, set: (n) => store.commit('period', Number(n)) })
const notice = ref('')
let timer
function notify(msg) {
  notice.value = msg
  clearTimeout(timer)
  timer = setTimeout(() => (notice.value = ''), 3400)
}
watch(
  () => route.name,
  () => (notice.value = ''),
)
function download() {
  const data = exportCSV(store.getters.report.rows)
  const url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'gravity-' + s.period + '-days.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  notify('Отчёт по всем кампаниям выгружен')
}
</script>
<template>
  <aside>
    <div class="brand"><img src="/mark.svg" alt="" width="34" />Pulseboard</div>
    <div class="client">
      <i><Mountain :size="19" /></i>
      <div><b>Гравити</b><small>Спорттовары</small></div>
    </div>
    <nav aria-label="Разделы">
      <RouterLink v-for="[to, icon, title] in routes" :key="to" :to="to">
        <component :is="icon" :size="19" />{{ title
        }}<span v-if="to === '/history' && s.history.length">{{ s.history.length }}</span>
      </RouterLink>
    </nav>
    <div class="sidefoot">
      <p><Database :size="16" />Демоданные</p>
      <small>Изменения хранятся только в этом браузере.</small>
      <a href="https://github.com/ASimonyan1/pulseboard" target="_blank" rel="noopener"
        ><CodeXml :size="17" /> Код проекта</a
      >
    </div>
  </aside>
  <main>
    <div class="mobileBrand">
      <div class="brand"><img src="/mark.svg" width="27" alt="" />Pulseboard</div>
      <small>Гравити · Демо</small>
    </div>
    <header>
      <h1>{{ route.name }}</h1>
      <div class="tools" v-if="route.path !== '/history' && !s.loading && !s.failed">
        <label class="btn date"
          ><CalendarDays :size="16" />{{ rangeLabel(s.period) }}<ChevronDown :size="15" />
          <select aria-label="Период отчёта" v-model="period">
            <option v-for="days in [7, 14, 30]" :value="days" :key="days">
              {{ rangeLabel(days) }} · {{ days }} дн.
            </option>
          </select></label
        >
        <button
          class="btn primary"
          title="Экспорт всех кампаний в CSV"
          aria-label="Экспорт всех кампаний в CSV"
          @click="download"
        >
          <Download :size="16" /><span>Экспорт CSV</span>
        </button>
      </div>
    </header>
    <div v-if="s.failed" class="card empty" role="alert">
      <TriangleAlert />Не удалось загрузить данные<button class="btn" @click="store.dispatch('load')">
        <RotateCcw :size="16" />Повторить
      </button>
    </div>
    <div class="card empty" v-else-if="s.loading" role="status">Загружаем отчёт…</div>
    <template v-else>
      <p class="warn" v-if="s.storageIssue">Не удалось прочитать или сохранить историю в браузере.</p>
      <RouterView @notice="notify" />
    </template>
    <div class="toast" role="status" v-if="notice">
      {{ notice
      }}<button class="icon" aria-label="Скрыть уведомление" @click="notice = ''">
        <X :size="15" />
      </button>
    </div>
  </main>
</template>
