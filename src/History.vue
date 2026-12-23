<script setup>
import { useStore } from 'vuex'
import { computed, ref } from 'vue'
import { Undo2, ArrowRight, History, Zap } from '@lucide/vue'
import { rub } from './format.js'
const store = useStore(),
  emit = defineEmits(['notice'])
const entries = computed(() => [...store.state.history].reverse())
const date = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short' })
const resetting = ref(false)
function undo(all = false) {
  if (all) store.dispatch('save', [])
  else store.dispatch('undo')
  resetting.value = false
  emit('notice', all ? 'Демо сброшено' : 'Последнее действие отменено')
}
</script>
<template>
  <section v-if="!entries.length" class="card empty">
    <History :size="32" />
    <h2>История пока пуста</h2>
    <span>Здесь появятся изменения статусов и дневных лимитов.</span>
    <RouterLink class="btn soft" to="/rules"><Zap :size="16" />Проверить правило</RouterLink>
  </section>
  <template v-else>
    <div class="titlebar reset">
      <small>Отменяйте изменения по порядку, начиная с последнего.</small>
      <button class="btn" v-if="!resetting" @click="resetting = true">Сбросить демо</button>
      <div v-else class="tools">
        <button class="btn" @click="resetting = false">Назад</button
        ><button class="btn primary" @click="undo(true)">Сбросить все изменения</button>
      </div>
    </div>
    <section class="card panel" v-for="(event, i) in entries" :key="event.at">
      <div class="titlebar reset">
        <div>
          <h2>{{ event.label }}</h2>
          <small>{{ date.format(event.at) }}</small>
        </div>
        <button v-if="i === 0" class="btn" @click="undo()"><Undo2 :size="16" />Отменить</button>
      </div>
      <div class="change" v-for="c in event.changes" :key="c.id + c.kind">
        <div>
          <b>{{ c.name }}</b
          ><small>{{ c.kind === 'budget' ? 'Дневной лимит' : 'Статус' }}</small>
        </div>
        <div class="diff">
          {{ c.kind === 'budget' ? rub(c.old) : c.old === 'active' ? 'Активна' : 'Пауза' }}
          <ArrowRight :size="15" />
          <b>{{ c.kind === 'budget' ? rub(c.value) : c.value === 'active' ? 'Активна' : 'Пауза' }}</b>
        </div>
      </div>
    </section>
  </template>
</template>
