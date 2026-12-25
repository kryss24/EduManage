import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type Dispatch, type SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SubjectDto, SubjectInput } from '../../api/types/teachersSubjects'

interface InlineCoefficientParams {
  updateSubject: UseMutationResult<
    SubjectDto,
    Error,
    { id: string; payload: Partial<Pick<SubjectInput, 'name' | 'coefficient' | 'teacher'>> },
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
}

/** Modification du coefficient directement dans le tableau. */
export function useInlineCoefficient({ updateSubject, setFeedback }: InlineCoefficientParams) {
  const [inlineError, setInlineError] = useState<string | null>(null)
  const [editingCoefs, setEditingCoefs] = useState<Record<string, string>>({})

  const handleSaveInlineCoefficient = async (subject: SubjectDto) => {
    const raw = editingCoefs[subject.id]
    if (raw === undefined) return
    const nextCoef = Number(raw)
    setInlineError(null)
    if (!Number.isInteger(nextCoef) || nextCoef < 1) {
      setInlineError(
        `Le coefficient de « ${subject.name} » doit être un entier supérieur ou égal à 1.`,
      )
      return
    }
    try {
      await updateSubject.mutateAsync({
        id: subject.id,
        payload: { coefficient: nextCoef },
      })
      setEditingCoefs((prev) => {
        const next = { ...prev }
        delete next[subject.id]
        return next
      })
      setFeedback(`Coefficient de « ${subject.name} » mis à jour (${nextCoef}).`)
    } catch (err) {
      setInlineError(getHumanErrorMessage(err))
    }
  }

  return { editingCoefs, setEditingCoefs, handleSaveInlineCoefficient, inlineError, setInlineError }
}

export type InlineCoefficient = ReturnType<typeof useInlineCoefficient>
