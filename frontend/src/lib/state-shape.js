// Canonical, non-destructive shape guard for profiles loaded from localStorage, Firestore,
// backups or another app version. It fills missing containers and repairs malformed containers
// without changing valid routine IDs, exercise prescriptions, weekday assignments or workout logs.
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value)
const clone = value => JSON.parse(JSON.stringify(value))

const asRecords = value => Array.isArray(value) ? value.filter(isRecord) : []

function normalizeRoutine(value, index) {
  if (!isRecord(value)) return null
  const routine = { ...value }
  // A routine with a missing ID cannot be referenced by week/dayPlan. Give it a stable local
  // identity rather than letting a partial legacy object break list keys or editor routes.
  if (typeof routine.id !== 'string' || !routine.id.trim()) routine.id = `legacy-routine-${index + 1}`
  routine.ex = Array.isArray(routine.ex)
    ? routine.ex.filter(isRecord).map(exercise => ({ ...exercise }))
    : []
  if (routine.rirTarget != null) {
    const rir = Number(routine.rirTarget)
    if (Number.isFinite(rir)) routine.rirTarget = Math.max(0, Math.min(5, rir))
    else delete routine.rirTarget
  }
  return routine
}

function normalizeWeek(value, routineIds) {
  if (!isRecord(value)) return {}
  const week = {}
  for (let day = 0; day < 7; day++) {
    const raw = value[day]
    const ids = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []
    const valid = ids.filter(id => typeof id === 'string' && routineIds.has(id))
    if (valid.length) week[day] = [...new Set(valid)]
  }
  return week
}

/**
 * Overlay a possibly partial/old profile on defaults, then guarantee the containers consumed
 * during Home/Plan/Workout rendering. Unknown top-level fields and valid records are preserved.
 */
export function normalizeProfileState(raw, defaults = {}) {
  const base = isRecord(defaults) ? clone(defaults) : {}
  const source = isRecord(raw) ? raw : {}
  const state = Object.assign(base, source)

  state.routines = asRecords(state.routines)
    .map(normalizeRoutine)
    .filter(Boolean)
  const routineIds = new Set(state.routines.map(routine => routine.id))
  state.week = normalizeWeek(state.week, routineIds)
  state.dayPlan = isRecord(state.dayPlan) ? state.dayPlan : {}

  state.workouts = asRecords(state.workouts).map(workout => ({
    ...workout,
    entries: asRecords(workout.entries).map(entry => ({
      ...entry,
      sets: Array.isArray(entry.sets) ? entry.sets.filter(isRecord).map(set => ({ ...set })) : [],
    })),
  }))
  state.bodyweight = asRecords(state.bodyweight)
  state.customEx = asRecords(state.customEx)
  state.measurements = asRecords(state.measurements)
  state.equipProfiles = asRecords(state.equipProfiles)
  state.favEx = Array.isArray(state.favEx) ? state.favEx.filter(id => typeof id === 'string') : []

  if (isRecord(state.active)) {
    state.active = {
      ...state.active,
      entries: asRecords(state.active.entries).map(entry => ({
        ...entry,
        sets: Array.isArray(entry.sets) ? entry.sets.filter(isRecord).map(set => ({ ...set })) : [],
      })),
    }
  } else if (state.active !== null) state.active = null

  if (isRecord(state.queue)) {
    state.queue = { ...state.queue, ids: Array.isArray(state.queue.ids) ? state.queue.ids.filter(id => typeof id === 'string') : [] }
  }
  if (isRecord(state.rotation)) {
    state.rotation = { ...state.rotation, sequence: Array.isArray(state.rotation.sequence) ? state.rotation.sequence.filter(id => typeof id === 'string') : [] }
  }
  state.programmes = isRecord(state.programmes) ? state.programmes : {}
  state.exWeights = isRecord(state.exWeights) ? state.exWeights : {}
  state.exAliases = isRecord(state.exAliases) ? state.exAliases : {}
  state.exNotes = isRecord(state.exNotes) ? state.exNotes : {}

  return state
}
