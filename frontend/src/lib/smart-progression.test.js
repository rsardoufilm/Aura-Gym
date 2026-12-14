import { describe, expect, it } from 'vitest'
import { smartProgressionFor } from './smart-progression.js'

const entry = { id: 'bench', rid: 'push', target: { mode: 'reps', sets: 3, repsMin: 8, reps: 10, weight: 60 } }
const state = (sets, rirTarget = 2) => ({
  unit: 'kg',
  routines: [{ id: 'push', rirTarget }],
  workouts: [{ id: 'w1', d: '2026-12-10', start: 1, entries: [{ id: 'bench', rid: 'push', target: entry.target, sets }] }]
})
const setsAt = (reps, rir = 2, weight = 60) => reps.map(r => ({ done: true, w: weight, r, rir }))

describe('smart progressive overload', () => {
  it('raises the load only after every set reaches the top with the target RIR', () => {
    const result = smartProgressionFor(state(setsAt([10, 10, 10], 3)), entry)
    expect(result).toMatchObject({ kind: 'up', apply: { weight: 62.5, reps: 8 } })
  })

  it('keeps the load and adds reps while the user is still inside the range', () => {
    const result = smartProgressionFor(state(setsAt([9, 9, 8], 3)), entry)
    expect(result).toMatchObject({ kind: 'reps', apply: { weight: 60, reps: 9 } })
  })

  it('consolidates the current load when effort is harder than the target', () => {
    const result = smartProgressionFor(state(setsAt([10, 10, 10], 0)), entry)
    expect(result).toMatchObject({ kind: 'hold', apply: { weight: 60, reps: 10 } })
  })

  it('does not increase load when effort was not recorded', () => {
    const result = smartProgressionFor(state(setsAt([10, 10, 10], null)), entry)
    expect(result).toMatchObject({ kind: 'effort', apply: { weight: 60, reps: 10 } })
  })

  it('returns no suggestion when there is no completed session', () => {
    expect(smartProgressionFor({ unit: 'kg', routines: [], workouts: [] }, entry)).toBeNull()
  })
})
