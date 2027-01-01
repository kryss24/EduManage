import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { PlanAnswers, YearPlanDto } from '../../api/types/yearPlans'
import { installmentsNeeded } from './answers'
import { usePlanMutations } from './hooks'

/** Ce qui ne peut pas être enregistré à moitié. */
function missingIn(plan: YearPlanDto, answers: PlanAnswers): string {
  if (!answers.start_date || !answers.end_date) return 'Donnez le début et la fin de l’année.'
  const sequences = answers.sequences
  if (answers.keep_sequences && sequences.some((row) => !row.start_date || !row.end_date)) {
    return 'Donnez les deux dates de chaque séquence.'
  }
  const needed = installmentsNeeded(plan, answers)
  const chosen = answers.due_dates.filter(Boolean).length
  if (answers.fees !== 'LATER' && !answers.shift_due_dates && chosen < needed) {
    return 'Donnez la date de chaque tranche.'
  }
  return Number.isNaN(answers.pass_average) ? 'Donnez la moyenne demandée.' : ''
}

/** Réponses affichées : celles du serveur, plus les changements pas encore envoyés. */
export function useAnswers(plan: YearPlanDto) {
  const { save } = usePlanMutations(plan.id)
  const [edits, setEdits] = useState<Partial<PlanAnswers>>({})
  const [error, setError] = useState('')
  const answers: PlanAnswers = { ...plan.answers, ...edits }

  const change = (part: Partial<PlanAnswers>) => {
    setError('')
    setEdits((current) => ({ ...current, ...part }))
  }

  /** Vrai une fois enregistré ; sinon, l'écran ne bouge pas et dit pourquoi. */
  const saveAll = async (step?: number): Promise<boolean> => {
    const missing = missingIn(plan, answers)
    if (missing) {
      setError(missing)
      return false
    }
    const sent = { ...edits }
    if (!answers.keep_sequences) delete sent.sequences
    if (answers.shift_due_dates) delete sent.due_dates
    try {
      await save.mutateAsync({ step, answers: sent })
      setEdits({})
      setError('')
      return true
    } catch (reason) {
      setError(getHumanErrorMessage(reason))
      return false
    }
  }

  const hasEdits = Object.keys(edits).length > 0
  return { answers, change, saveAll, hasEdits, isSaving: save.isPending, error, setError }
}
