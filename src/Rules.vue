<script setup>
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'
import { ChevronDown, Check, Zap, ArrowRight, History, Undo2 } from '@lucide/vue'
import { preview } from './rules.js'
import { rub } from './format.js'
const store = useStore(),
  emit = defineEmits(['notice'])
const limit = ref(2000),
  cut = ref(15),
  action = ref('cut'),
  excluded = ref(new Set()),
  applied = ref(false)
const valid = computed(
  () =>
    Number.isInteger(limit.value) &&
    limit.value >= 1 &&
    limit.value <= 1000000 &&
    (action.value === 'pause' || (Number.isInteger(cut.value) && cut.value >= 1 && cut.value <= 90)),
)
const matches = computed(() =>
  preview(store.getters.report.rows, { limit: limit.value, cut: cut.value, action: action.value }),
)
const chosen = computed(() => matches.value.filter((c) => !excluded.value.has(c.id)))
const delta = computed(() => chosen.value.reduce((sum, c) => sum + c.old - c.value, 0))
function include(id, enabled) {
  if (enabled) excluded.value.delete(id)
  else excluded.value.add(id)
}
watch([action, cut, limit, () => store.state.period], () => (applied.value = false))
function run() {
  if (!valid.value || !chosen.value.length || applied.value) return
  const label =
    'CPA выше ' +
    rub(limit.value) +
    ' за ' +
    store.state.period +
    ' дн. · ' +
    (action.value === 'pause' ? 'Пауза' : 'Снижение на ' + cut.value + '%')
  store.dispatch('apply', { changes: chosen.value, label })
  applied.value = true
}
function undo() {
  store.dispatch('undo')
  applied.value = false
  emit('notice', 'Изменения отменены')
}
</script>
<template>
  <section class="card panel">
    <h2><Zap :size="19" /> Правило по стоимости конверсии</h2>
    <p>Проверяем все активные кампании, у которых за выбранный период была хотя бы одна конверсия.</p>
    <div class="rule-fields">
      <label class="label"
        >Если CPA выше, ₽<input
          class="input"
          type="number"
          min="1"
          max="1000000"
          v-model.number="limit"
      /></label>
      <div class="label">
        Действие<label class="btn"
          >{{ action === 'cut' ? 'Снизить дневной лимит' : 'Поставить на паузу'
          }}<ChevronDown :size="16" /><select aria-label="Действие" v-model="action">
            <option value="cut">Снизить дневной лимит</option>
            <option value="pause">Поставить на паузу</option>
          </select></label
        >
      </div>
      <label v-if="action === 'cut'" class="label"
        >Снизить на, %<input class="input" type="number" min="1" max="90" v-model.number="cut"
      /></label>
    </div>
    <p v-if="!valid" class="warn" role="alert">
      Введите целую сумму от 1 до 1 000 000 ₽.
      {{ action === 'cut' ? 'Процент снижения — целое число от 1 до 90.' : '' }}
    </p>
    <small v-else>Правило запускается вручную. Исторические показатели не изменятся.</small>
  </section>
  <section v-if="applied" class="card empty" role="status">
    <h2><Check :size="20" />Изменения применены</h2>
    <div class="tools">
      <button class="btn" @click="undo"><Undo2 :size="16" />Отменить</button
      ><RouterLink class="btn primary" to="/history"><History :size="16" />К истории</RouterLink>
    </div>
  </section>
  <section v-else-if="valid" class="card panel">
    <h2>
      Предпросмотр <span class="count">{{ matches.length }}</span>
    </h2>
    <p v-if="!matches.length">
      Подходящих кампаний нет. Попробуйте уменьшить порог CPA или сменить период.
    </p>
    <template v-else>
      <p>Снимите отметку с кампании, если хотите оставить её без изменений.</p>
      <label v-for="c in matches" :key="c.id" class="change">
        <input
          type="checkbox"
          :checked="!excluded.has(c.id)"
          @change="include(c.id, $event.target.checked)"
        />
        <div>
          <b>{{ c.name }}</b
          ><small>CPA {{ c.cpa.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) }} ₽</small>
        </div>
        <div class="diff">
          {{ c.kind === 'budget' ? rub(c.old) : 'Активна' }} <ArrowRight :size="15" />
          <b>{{ c.kind === 'budget' ? rub(c.value) : 'Пауза' }}</b>
        </div>
      </label>
      <div class="actions">
        <span v-if="action === 'cut'"
          >Снижение дневных лимитов <b>{{ rub(delta) }}</b></span
        >
        <span v-else
          >Кампаний к остановке <b>{{ chosen.length }}</b></span
        >
        <button class="btn primary" @click="run" :disabled="!chosen.length">
          <Check :size="16" />Применить изменения ({{ chosen.length }})
        </button>
      </div>
    </template>
  </section>
</template>
