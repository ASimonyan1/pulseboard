export function preview(rows, { limit, cut, action }) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000000 || !['pause', 'cut'].includes(action))
    return []
  if (action === 'cut' && (!Number.isInteger(cut) || cut < 1 || cut > 90)) return []
  const result = []
  for (const row of rows) {
    if (row.status !== 'active' || !Number.isFinite(row.current.cpa) || row.current.cpa <= limit)
      continue
    const kind = action === 'pause' ? 'status' : 'budget'
    const value =
      kind === 'status' ? 'paused' : Math.max(100, Math.round((row.budget * (100 - cut)) / 100))
    if (row[kind] !== value)
      result.push({ id: row.id, name: row.name, kind, old: row[kind], value, cpa: row.current.cpa })
  }
  return result
}

export function validChange(change, campaigns) {
  if (!change || !campaigns.some((c) => c.id === change.id)) return false
  const allowed = (value) =>
    change.kind === 'status'
      ? ['active', 'paused'].includes(value)
      : change.kind === 'budget' && Number.isInteger(value) && value >= 100 && value <= 1000000
  return allowed(change.old) && allowed(change.value) && change.value !== change.old
}

export function replay(base, events) {
  const copy = base.map((row) => ({ ...row }))
  for (const event of events) {
    if (
      !Array.isArray(event?.changes) ||
      !Number.isFinite(event.at) ||
      !Number.isFinite(new Date(event.at).getTime()) ||
      typeof event.label !== 'string'
    )
      throw new Error('Bad event')
    for (const change of event.changes) {
      if (!validChange(change, copy)) throw new Error('Bad change')
      const row = copy.find((r) => r.id === change.id)
      if (row[change.kind] !== change.old) throw new Error('Outdated change')
      row[change.kind] = change.value
    }
  }
  return copy
}
