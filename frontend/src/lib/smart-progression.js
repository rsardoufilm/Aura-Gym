// Sugestão local de sobrecarga progressiva. É uma orientação derivada do histórico;
// não altera sessões concluídas nem grava contadores próprios no estado.
import { lastEntryFor, modeOf, isBw } from './history.js'
import { rirOf } from './effort.js'
import { isWarmupRow } from './workout-model.js'
import { isAssisted } from './exercises.js'
import { weightIncrement, stepWeight } from './progression.js'
import { isPyramid } from './pyramid.js'
import { ownedWeightsFor, stepOwned } from './dumbbells.js'

const round = value => Math.round(Number(value) * 10) / 10

/**
 * Analisa a última sessão válida do exercício e sugere um único próximo passo.
 * Só considera séries de trabalho concluídas. Sem RIR registrado, não presume
 * que a carga pode subir: mantém a carga e pede um registro de esforço.
 */
export function smartProgressionFor(S, entry) {
  if (!S || !entry?.id || modeOf({ ...(entry.target || {}), id: entry.id }) !== 'reps' || isPyramid(entry.target || {})) return null

  const last = lastEntryFor(S, entry.id, entry.rid)
  if (!last?.sets?.length) return null

  const work = last.sets.filter(set => set?.done && !isWarmupRow(set) && Number(set.r) > 0)
  if (!work.length) return null

  const target = entry.target || {}
  const routine = (S.routines || []).find(item => item.id === entry.rid)
  // `planned` preserves the original range even when the existing progression engine has
  // already moved today's working target to the lower end of that range.
  const prescription = entry.planned || target
  const top = Math.max(1, Number(prescription.reps) || Number(target.reps) || Number(last.target?.reps) || 10)
  const bottom = Math.max(1, Math.min(top, Number(prescription.repsMin ?? target.repsMin) || top))
  const expectedSets = Math.max(1, Number(prescription.sets ?? target.sets) || work.length)
  const targetRir = Math.max(0, Math.min(5, Number(target.rirTarget ?? routine?.rirTarget ?? 2)))
  const reps = work.map(set => Number(set.r) || 0)
  const minimumReps = Math.min(...reps)
  const allSetsReachedTop = work.length >= expectedSets && reps.every(value => value >= top)
  const rated = work.map(rirOf).filter(value => value != null && Number.isFinite(value))
  const averageRir = rated.length ? round(rated.reduce((sum, value) => sum + value, 0) / rated.length) : null
  const weights = work.map(set => Number(set.w) || 0).filter(value => value >= 0)
  const weight = weights.length ? weights[0] : Number(target.weight) || 0
  const unit = S.unit || 'kg'
  const assisted = isAssisted({ id: entry.id })
  const bodyweight = isBw({ ...(target || {}), id: entry.id }) || weight <= 0
  const increment = Math.max(0.1, Number(weightIncrement({ ...target, id: entry.id }, unit)) || 2.5)

  // RIR baixo pede consolidação; não se aumenta a carga só porque a meta de reps apareceu.
  if (averageRir != null && averageRir < targetRir) {
    return {
      kind: 'hold', last, work, weight, reps: minimumReps, averageRir, targetRir, unit,
      why: 'Effort was harder than your target. Keep the load and consolidate your form before increasing it.',
      apply: { weight, reps: minimumReps }
    }
  }

  if (allSetsReachedTop) {
    if (averageRir == null) {
      return {
        kind: 'effort', last, work, weight, reps: top, averageRir, targetRir, unit,
        why: 'You reached the top of the range, but did not log RIR. Keep the load and record effort before increasing it.',
        apply: { weight, reps: top }
      }
    }
    if (bodyweight) {
      return {
        kind: 'reps', last, work, weight, reps: top + 1, averageRir, targetRir, unit,
        why: 'You completed every set at the target effort. Try one more rep per set.',
        apply: { weight, reps: top + 1 }
      }
    }
    const config = { ...target, id: entry.id }
    const owned = ownedWeightsFor(S, config)
    const nextWeight = owned ? stepOwned(owned, weight, assisted ? -1 : 1) : stepWeight(weight, increment, assisted ? -1 : 1)
    const actualIncrement = Math.round(Math.abs(nextWeight - weight) * 100) / 100
    if (nextWeight > 0 && nextWeight !== weight) {
      return {
        kind: 'up', last, work, weight, reps: bottom, averageRir, targetRir, unit,
        why: assisted
          ? 'You reached the top of the range at the target effort. Reduce assistance by {0} {1} and return to {2} reps.'
          : 'You reached the top of the range at the target effort. Increase the load by {0} {1} and return to {2} reps.',
        whyArgs: [actualIncrement, unit, bottom],
        apply: { weight: nextWeight, reps: bottom }
      }
    }
  }

  if (averageRir == null) {
    return {
      kind: 'effort', last, work, weight, reps: Math.min(top, Math.max(bottom, minimumReps + 1)), averageRir, targetRir, unit,
      why: 'Keep the load, try one more rep when possible, and log RIR to guide the next step.',
      apply: { weight, reps: Math.min(top, Math.max(bottom, minimumReps + 1)) }
    }
  }

  const nextReps = Math.min(top, Math.max(bottom, minimumReps + 1))
  return {
    kind: 'reps', last, work, weight, reps: nextReps, averageRir, targetRir, unit,
    why: 'Keep the load and aim for {0} reps per set without exceeding your target effort.',
    whyArgs: [nextReps],
    apply: { weight, reps: nextReps }
  }
}
