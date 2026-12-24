import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { extractSequenceError, getHumanErrorMessage } from '../../api/errors'
import type { AcademicYearDto, SequencePeriodInput, SequenceDto } from '../../api/generated/schema'
import { EMPTY_PERIODS } from './sequencePeriods'

interface SequenceWizardParams {
  setSequenceRowError: Dispatch<SetStateAction<{ number: number; message: string } | null>>
  generateSequences: UseMutationResult<
    SequenceDto[],
    Error,
    { yearId: string; periods: SequencePeriodInput[] },
    unknown
  >
  setSelectedYearForSeqs: Dispatch<SetStateAction<AcademicYearDto | null>>
}

/** Génération des six séquences d’une année. */
export function useSequenceWizard({
  setSequenceRowError,
  generateSequences,
  setSelectedYearForSeqs,
}: SequenceWizardParams) {
  const [wizardYear, setWizardYear] = useState<AcademicYearDto | null>(null)
  const [periods, setPeriods] = useState<SequencePeriodInput[]>(EMPTY_PERIODS)
  const [wizardError, setWizardError] = useState<string | null>(null)

  const openWizard = (year: AcademicYearDto) => {
    setWizardYear(year)
    setPeriods(EMPTY_PERIODS.map((p) => ({ ...p })))
    setWizardError(null)
    setSequenceRowError(null)
  }

  const handleWizardSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!wizardYear) return
    setWizardError(null)
    setSequenceRowError(null)
    try {
      await generateSequences.mutateAsync({ yearId: wizardYear.id, periods })
      setSelectedYearForSeqs(wizardYear)
      setWizardYear(null)
    } catch (err) {
      const seqErr = extractSequenceError(err)
      if (seqErr?.sequenceNumber) {
        setSequenceRowError({
          number: seqErr.sequenceNumber,
          message: seqErr.message,
        })
      } else {
        setWizardError(getHumanErrorMessage(err))
      }
    }
  }

  return {
    openWizard,
    wizardYear,
    setWizardYear,
    handleWizardSubmit,
    wizardError,
    periods,
    setPeriods,
  }
}

export type SequenceWizard = ReturnType<typeof useSequenceWizard>
