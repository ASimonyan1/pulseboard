import { createStore } from 'vuex'
import { report } from './domain.js'
import { replay } from './rules.js'
const key = 'pulseboard:gravity:v1'
export const store = createStore({
  state: () => ({
    base: [],
    history: [],
    period: 30,
    metric: 'spend',
    storageIssue: false,
    loading: true,
    failed: false,
  }),
  getters: {
    campaigns: (state) => replay(state.base, state.history),
    report: (state, getters) => report(getters.campaigns, state.period),
  },
  mutations: {
    start(s) {
      s.loading = true
      s.failed = false
    },
    fail(s) {
      s.failed = true
      s.loading = false
    },
    loaded(s, { base, history }) {
      s.base = base
      s.history = history
      s.loading = false
    },
    storageWarning(s) {
      s.storageIssue = true
    },
    period(s, n) {
      if ([7, 14, 30].includes(n)) s.period = n
    },
    metric(s, id) {
      s.metric = id
    },
    events(s, events) {
      s.history = events
    },
  },
  actions: {
    async load({ commit }) {
      commit('start')
      try {
        const response = await fetch(import.meta.env.BASE_URL + 'campaigns.json')
        if (!response.ok) throw new Error('Failed to fetch')
        const base = await response.json()
        if (
          !Array.isArray(base) ||
          !base.length ||
          base.some((c) => !Array.isArray(c.days) || c.days.length < 60)
        )
          throw new Error('Invalid data')
        report(base)
        let history = []
        try {
          const saved = JSON.parse(localStorage.getItem(key) ?? '[]')
          if (!Array.isArray(saved)) throw new Error('Invalid history')
          replay(base, saved)
          history = saved
        } catch {
          commit('storageWarning')
        }
        commit('loaded', { base, history })
      } catch {
        commit('fail')
      }
    },
    save({ state, commit }, events) {
      replay(state.base, events)
      commit('events', events)
      try {
        localStorage.setItem(key, JSON.stringify(events))
      } catch {
        commit('storageWarning')
      }
    },
    apply({ state, dispatch }, { label, changes }) {
      if (!changes.length) return
      return dispatch('save', [...state.history, { at: Date.now(), label, changes }])
    },
    undo({ state, dispatch }) {
      return dispatch('save', state.history.slice(0, -1))
    },
  },
})
