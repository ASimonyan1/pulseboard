<script setup>
import { useStore } from 'vuex'
import { useRoute, useRouter } from 'vue-router'
import { computed, ref, nextTick } from 'vue'
import {
  Search,
  ChevronDown,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  Pencil,
  ArrowRight,
  X,
  Check,
  Zap,
} from '@lucide/vue'
import { channels, channelColors, fmt, rub } from './format.js'
const props = defineProps({ compact: Boolean })
const emit = defineEmits(['notice'])
const store = useStore(),
  route = useRoute(),
  router = useRouter()
const search = ref(''),
  status = ref(''),
  sort = ref('spend'),
  desc = ref(true)
const channel = computed({
  get: () => (channels.includes(route.query.channel) ? route.query.channel : ''),
  set: (n) => router.replace({ query: n ? { channel: n } : {} }),
})
function clearFilters() {
  search.value = ''
  channel.value = ''
  status.value = ''
}
const rows = computed(() =>
  store.getters.report.rows
    .filter(
      (row) =>
        (!channel.value || row.channel === channel.value) &&
        (!status.value || row.status === status.value) &&
        row.name.toLowerCase().includes(search.value.trim().toLowerCase()),
    )
    .sort((a, b) => {
      const key = sort.value
      const val = (x) => (key === 'budget' ? x.budget : x.current[key])
      if (val(a) == null || val(b) == null) return (val(a) == null) - (val(b) == null)
      return (desc.value ? -1 : 1) * (val(a) - val(b))
    }),
)
const columns = {
  budget: 'Лимит / день',
  spend: 'Расходы',
  clicks: 'Клики',
  conversions: 'Цели',
  cpa: 'CPA',
  roas: 'ROAS',
}
function order(key) {
  desc.value = sort.value === key ? !desc.value : true
  sort.value = key
}
const dialog = ref(null),
  selected = ref(),
  draft = ref(0),
  enabled = ref(false)
async function edit(row) {
  selected.value = row
  draft.value = row.budget
  enabled.value = row.status === 'active'
  await nextTick()
  dialog.value.showModal()
}
const valid = computed(
  () => Number.isInteger(draft.value) && draft.value >= 100 && draft.value <= 1000000,
)
const changes = computed(() => {
  if (!selected.value) return []
  const row = selected.value
  const options = { status: enabled.value ? 'active' : 'paused', budget: draft.value }
  return Object.entries(options)
    .filter(([k, v]) => row[k] !== v)
    .map(([kind, value]) => ({ id: row.id, name: row.name, kind, old: row[kind], value }))
})
async function submit() {
  if (!changes.value.length || !valid.value) return
  await store.dispatch('apply', { changes: changes.value, label: 'Настройки кампании' })
  dialog.value.close()
  emit('notice', 'Изменения сохранены в истории')
}
</script>
<template>
  <section class="card data">
    <div v-if="props.compact" class="titlebar">
      <h2>
        Кампании <span class="count">{{ rows.length }}</span>
      </h2>
      <RouterLink class="link" to="/campaigns">Все кампании <ArrowRight :size="15" /></RouterLink>
    </div>
    <div v-else class="titlebar filters">
      <label class="input search"
        ><Search :size="17" /><input
          type="search"
          aria-label="Поиск кампаний"
          v-model="search"
          placeholder="Поиск кампаний"
      /></label>
      <label class="btn"
        >{{ channel || 'Все каналы' }}<ChevronDown :size="15" /><select
          v-model="channel"
          aria-label="Канал"
        >
          <option value="">Все каналы</option>
          <option v-for="c in channels" :key="c">{{ c }}</option>
        </select></label
      >
      <label class="btn"
        >{{ status === 'active' ? 'Активные' : status ? 'На паузе' : 'Все статусы'
        }}<ChevronDown :size="15" /><select v-model="status" aria-label="Статус">
          <option value="">Все статусы</option>
          <option value="active">Активные</option>
          <option value="paused">На паузе</option>
        </select></label
      >
      <RouterLink class="btn soft" to="/rules"><Zap :size="15" />Проверить правило</RouterLink>
    </div>
    <div v-if="rows.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Название</th>
            <th>Канал</th>
            <th
              v-for="(label, key) in columns"
              :key="key"
              :aria-sort="sort === key ? (desc ? 'descending' : 'ascending') : 'none'"
            >
              <button @click="order(key)">
                {{ label
                }}<component
                  :is="sort === key ? (desc ? ArrowDown : ArrowUp) : ArrowUpDown"
                  :size="12"
                />
              </button>
            </th>
            <th aria-label="Изменить" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in compact ? rows.slice(0, 5) : rows" :key="row.id">
            <td>
              <button class="name" @click="edit(row)">
                <i
                  class="dot"
                  :class="{ pause: row.status === 'paused' }"
                  :title="row.status === 'paused' ? 'На паузе' : 'Активна'"
                />{{ row.name }}<span v-if="row.status === 'paused'">Пауза</span>
              </button>
            </td>
            <td>
              <span class="tag" :style="{ '--tag': channelColors[channels.indexOf(row.channel)] }">{{
                row.channel
              }}</span>
            </td>
            <td
              v-for="(label, key) in columns"
              :key="key"
              :data-label="label"
              :class="{ positive: key === 'roas' && row.current.roas >= 4 }"
            >
              {{ fmt(key === 'budget' ? row.budget : row.current[key], key) }}
            </td>
            <td>
              <button class="icon" :aria-label="'Изменить ' + row.name" @click="edit(row)">
                <Pencil :size="15" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty">
      Кампании не найдены
      <button class="btn" @click="clearFilters">Сбросить фильтры</button>
    </div>
  </section>
  <p v-if="!compact" class="caption">
    CPA — стоимость конверсии. ROAS — отношение выручки к расходам. Цветная точка отмечает активные
    кампании.
  </p>
  <dialog ref="dialog" aria-labelledby="modal-title">
    <form v-if="selected" @submit.prevent="submit">
      <div class="titlebar">
        <h2 id="modal-title">{{ selected.name }}</h2>
        <button class="icon" type="button" aria-label="Закрыть" @click="dialog.close()">
          <X :size="18" />
        </button>
      </div>
      <p>{{ selected.channel }} · Расходы за период {{ rub(selected.current.spend) }}</p>
      <label class="label"
        >Дневной лимит, ₽<input
          class="input"
          type="number"
          min="100"
          max="1000000"
          required
          v-model.number="draft"
      /></label>
      <small>От 100 до 1 000 000 ₽</small>
      <label class="toggle"><input type="checkbox" v-model="enabled" />Кампания активна</label>
      <p>Изменения действуют в демо. Статистика прошлых дней сохранится.</p>
      <button class="btn primary" :disabled="!valid || !changes.length">
        <Check :size="16" />Сохранить
      </button>
    </form>
  </dialog>
</template>
