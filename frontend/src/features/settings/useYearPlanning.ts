import { useNavigate } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { AcademicYearDto } from '../../api/generated/schema'
import { startYearPlan, waiveDebts } from '../../api/resources/yearPlans'
import { useSchoolMutation, useYearPlansQuery } from '../newYear/hooks'

interface Params {
  setBannerError: (message: string | null) => void
  setFeedback: (message: string) => void
}

/** Préparation de l'année suivante, passage des élèves et impayés des années passées. */
export function useYearPlanning({ setBannerError, setFeedback }: Params) {
  const navigate = useNavigate()
  const plans = useYearPlansQuery().data
  const start = useSchoolMutation(startYearPlan)
  const waive = useSchoolMutation(waiveDebts)
  const openPlan = plans?.results.find((plan) => plan.year === null)

  /** Reprend la préparation en cours, ou en commence une. Avec une année : passage des élèves. */
  const startYear = async (year?: string) => {
    const known = year ? plans?.results.find((plan) => plan.year === year) : openPlan
    setBannerError(null)
    try {
      const plan = known ?? (await start.mutateAsync(year))
      navigate(`/settings/new-year/${plan.id}`)
    } catch (err) {
      setBannerError(getHumanErrorMessage(err))
    }
  }

  const setDebts = async (year: AcademicYearDto, waived: boolean) => {
    setBannerError(null)
    try {
      await waive.mutateAsync({ year: year.id, waived })
      setFeedback(
        waived
          ? `Les impayés de ${year.label} ne sont plus réclamés aux parents. Rien n’est effacé.`
          : `Les impayés de ${year.label} sont de nouveau visibles et payables.`,
      )
    } catch (err) {
      setBannerError(getHumanErrorMessage(err))
    }
  }

  return { plans, openPlan, startYear, setDebts, isPending: start.isPending || waive.isPending }
}
