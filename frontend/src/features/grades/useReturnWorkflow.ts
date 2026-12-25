import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { GradeWorkflowDetailDto, GradeWorkflowReturnInput } from '../../api/types/grades'

interface ReturnWorkflowParams {
  detail: GradeWorkflowDetailDto | undefined
  returnWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowReturnInput,
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
}

/** Renvoi des notes à l’enseignant, avec un motif. */
export function useReturnWorkflow({ detail, returnWorkflow, setFeedback }: ReturnWorkflowParams) {
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnComment, setReturnComment] = useState('')
  const [returnError, setReturnError] = useState<string | null>(null)

  const handleReturnSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!detail) return
    setReturnError(null)
    if (returnComment.trim().length < 3) {
      setReturnError('Saisissez un commentaire explicatif (au moins 3 caractères).')
      return
    }
    try {
      await returnWorkflow.mutateAsync({
        classroom: detail.summary.classroom,
        sequence: detail.summary.sequence,
        comment: returnComment.trim(),
      })
      setReturnComment('')
      setReturnOpen(false)
      setFeedback(
        `Les notes de ${detail.summary.classroom_name} ont été renvoyées à l'enseignant avec votre commentaire.`,
      )
    } catch (err) {
      setReturnError(getHumanErrorMessage(err))
    }
  }

  return {
    setReturnError,
    setReturnOpen,
    returnOpen,
    handleReturnSubmit,
    returnError,
    returnComment,
    setReturnComment,
  }
}

export type ReturnWorkflow = ReturnType<typeof useReturnWorkflow>
