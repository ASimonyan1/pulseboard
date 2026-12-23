import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { report } from '../src/domain.js'
import { preview, replay, validChange } from '../src/rules.js'
import { store } from '../src/store.js'

const campaigns = JSON.parse(readFileSync(new URL('../public/campaigns.json', import.meta.url), 'utf8'))
const { rows } = report(campaigns)
const rule = { limit: 2000, cut: 15, action: 'cut' }
const reduction = { at: 1, label: 'Снижение лимитов', changes: preview(rows, rule) }

test('default rule cuts only the two active campaigns above the CPA threshold', () => {
  const paused = rows.find((row) => row.id === 'c04')
  assert.equal(paused.status, 'paused')
  assert.ok(paused.current.cpa > rule.limit)
  assert.deepEqual(
    reduction.changes.map((c) => [c.id, c.kind, c.old, c.value]),
    [
      ['c02', 'budget', 8500, 7225],
      ['c06', 'budget', 14000, 11900],
    ],
  )
})

test('invalid or zero CPA and exact threshold do not trigger either action', () => {
  const cases = [null, undefined, NaN, Infinity, '3000', 0, rule.limit].map((cpa) => ({
    ...rows[0],
    current: { cpa },
  }))
  for (const action of ['cut', 'pause']) {
    assert.deepEqual(preview(cases, { ...rule, action }), [])
  }
})

test('a 7% cut on 250 rounds the exact half-ruble up to 233', () => {
  const eligible = rows.find((row) => row.id === 'c06')
  const [change] = preview([{ ...eligible, budget: 250 }], { ...rule, cut: 7 })
  assert.equal(change.value, 233)
})

test('pause changes status only and the next preview skips paused campaigns', () => {
  const pause = { action: 'pause', limit: 2000 }
  const changes = preview(rows, pause)
  assert.deepEqual(
    changes.map((c) => [c.id, c.kind, c.old, c.value]),
    [
      ['c02', 'status', 'active', 'paused'],
      ['c06', 'status', 'active', 'paused'],
    ],
  )
  const updated = replay(campaigns, [{ at: 2, label: 'Пауза', changes }])
  assert.deepEqual(preview(report(updated).rows, pause), [])
  assert.deepEqual(report(updated).current, report(campaigns).current)
})

test('a budget never falls below 100 and an unchanged limit produces no event', () => {
  const eligible = rows.find((row) => row.id === 'c06')
  assert.equal(preview([{ ...eligible, budget: 110 }], rule)[0].value, 100)
  assert.deepEqual(preview([{ ...eligible, budget: 100 }], rule), [])
})

test('invalid thresholds, percentages and unknown actions produce no preview', () => {
  for (const limit of [0, -1, 2000.5, '2000', NaN, 1_000_001]) {
    assert.deepEqual(preview(rows, { ...rule, limit }), [])
  }
  for (const cut of [0, -1, 91, 15.1, '15', NaN, undefined]) {
    assert.deepEqual(preview(rows, { ...rule, cut }), [])
  }
  assert.deepEqual(preview(rows, { ...rule, action: 'delete' }), [])
})

test('validChange enforces campaign identity, allowed fields, types and bounds', () => {
  const change = reduction.changes[0]
  for (const value of [100, 1_000_000]) {
    assert.ok(validChange({ ...change, value }, campaigns))
  }
  for (const patch of [
    { value: 99 },
    { value: 1_000_001 },
    { value: 500.5 },
    { value: '800' },
    { value: change.old },
    { old: 0 },
    { kind: 'days' },
    { id: 'missing' },
    { kind: 'status', old: 'active', value: 'deleted' },
  ]) {
    assert.equal(validChange({ ...change, ...patch }, campaigns), false)
  }
})

test('replay rejects stale or malformed events without editing source data', () => {
  const original = structuredClone(campaigns)
  assert.throws(() => replay(campaigns, [reduction, reduction]), /Outdated change/)
  assert.throws(() => replay(campaigns, [{ ...reduction, at: null }]), /Bad event/)
  const bad = { ...reduction, changes: [...reduction.changes, { id: 'invalid' }] }
  assert.throws(() => replay(campaigns, [bad]), /Bad change/)
  assert.deepEqual(campaigns, original)
})

test('Vuex persists a batch as one event and undo removes only the last batch', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const saved = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { setItem: (key, value) => saved.set(key, JSON.parse(value)) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
    store.commit('loaded', { base: [], history: [] })
  })
  store.commit('loaded', { base: campaigns, history: [] })
  await store.dispatch('apply', reduction)
  const first = replay(campaigns, [reduction])
  assert.equal(store.state.history.length, 1)
  assert.deepEqual(store.getters.campaigns, first)
  const pause = preview(store.getters.report.rows, { action: 'pause', limit: 2000 })
  await store.dispatch('apply', { label: 'Пауза', changes: pause })
  assert.equal(store.state.history.length, 2)
  await store.dispatch('undo')
  assert.equal(saved.size, 1)
  const history = [...saved.values()][0]
  assert.equal(history.length, 1)
  assert.deepEqual(replay(campaigns, history), first)
  assert.deepEqual(store.getters.campaigns, first)
  await store.dispatch('undo')
  assert.deepEqual(store.getters.campaigns, campaigns)
  assert.deepEqual([...saved.values()][0], [])
})
