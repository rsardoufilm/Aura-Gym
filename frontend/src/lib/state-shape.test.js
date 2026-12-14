import { describe, expect, it } from 'vitest'
import { effectiveRoutineIds, effectiveRoutines } from './history.js'
import { normalizeProfileState } from './state-shape.js'

const defaults = {
  routines: [], week: {}, dayPlan: {}, workouts: [], bodyweight: [],
  customEx: [], measurements: [], equipProfiles: [], favEx: [],
  active: null, queue: null, rotation: null, programmes: {},
  exWeights: {}, exAliases: {}, exNotes: {}, unit: 'kg',
}

describe('legacy profile shape recovery', () => {
  it('repairs missing and null plan containers without dropping valid routines or their prescriptions', () => {
    const legacy = normalizeProfileState({
      routines: [{ id: 'upper', name: 'Superior', ex: [{ id: '0025', sets: 3, reps: 10 }] }],
      week: null,
      dayPlan: null,
      workouts: null,
      bodyweight: null,
    }, defaults)

    expect(legacy.routines).toEqual([{ id: 'upper', name: 'Superior', ex: [{ id: '0025', sets: 3, reps: 10 }] }])
    expect(legacy.week).toEqual({})
    expect(legacy.dayPlan).toEqual({})
    expect(legacy.workouts).toEqual([])
    expect(legacy.bodyweight).toEqual([])
  })

  it('repairs partial routine records, RIR and weekday pointers while retaining valid assignments', () => {
    const state = normalizeProfileState({
      routines: [
        { id: 'upper', name: 'Superior', ex: null, rirTarget: 'not-a-number' },
        null,
        { id: 'lower', name: 'Inferior', ex: [{ id: '0042' }], rirTarget: 9 },
      ],
      week: { 1: ['upper', 'missing', null], 2: 'lower', 8: ['upper'] },
      dayPlan: null,
    }, defaults)

    expect(state.routines).toHaveLength(2)
    expect(state.routines[0]).toMatchObject({ id: 'upper', ex: [] })
    expect(state.routines[0]).not.toHaveProperty('rirTarget')
    expect(state.routines[1].rirTarget).toBe(5)
    expect(state.week).toEqual({ 1: ['upper', 'missing'], 2: ['lower'] })
  })

  it('keeps Home schedule readers safe with partial legacy Firestore/localStorage shapes', () => {
    const state = normalizeProfileState({
      routines: [{ id: 'upper', name: 'Superior' }],
      week: { 1: 'upper' },
      dayPlan: null,
      workouts: [{ id: 'old-session', entries: null }],
    }, defaults)

    expect(effectiveRoutineIds(state, '2026-12-14')).toEqual(['upper'])
    expect(effectiveRoutines(state, '2026-12-14')).toMatchObject([{ id: 'upper', ex: [] }])
    expect(state.workouts[0].entries).toEqual([])
  })

  it('keeps the schedule reader safe even before the store normalizer runs', () => {
    expect(effectiveRoutineIds({ routines: null, week: null, dayPlan: null, queue: null }, '2026-12-14')).toEqual([])
    expect(effectiveRoutines({ routines: null, week: null, dayPlan: null }, '2026-12-14')).toEqual([])
  })

  it('falls back to an empty, renderable profile when the saved root is not an object', () => {
    const state = normalizeProfileState(null, defaults)
    expect(state.routines).toEqual([])
    expect(state.week).toEqual({})
    expect(state.dayPlan).toEqual({})
    expect(state.workouts).toEqual([])
  })
})
