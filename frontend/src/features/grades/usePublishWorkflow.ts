import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { GradeWorkflowDetailDto, GradeWorkflowPublishInput } from '../../api/types/grades'

interface PublishWorkflowParams {
  detail: GradeWorkflowDetailDto | undefined
  publishWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowPublishInput,
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
}

/** Publication des notes aux parents. */
export function usePublishWorkflow({
  detail,
  publishWorkflow,
  setFeedback,
}: PublishWorkflowParams) {
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishConfirmed, setPublishConfirmed] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  const handlePublishSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!detail) return
    setPublishError(null)
    if (!publishConfirmed) {
      setPublishError('Cochez la confirmation d’irréversibilité pour continuer.')
      return
    }
    try {
      await publishWorkflow.mutateAsync({
        classroom: detail.summary.classroom,
        sequence: detail.summary.sequence,
        confirm_irreversible: true,
      })
      setPublishConfirmed(false)
      setPublishOpen(false)
      setFeedback(
        `Les résultats de ${detail.summary.classroom_name} (Séquence ${detail.summary.sequence_number}) sont publiés définitivement.`,
      )
    } catch (err) {
      setPublishError(getHumanErrorMessage(err))
    }
  }

  return {
    setPublishError,
    setPublishConfirmed,
    setPublishOpen,
    publishOpen,
    handlePublishSubmit,
    publishError,
    publishConfirmed,
  }
}

export type PublishWorkflow = ReturnType<typeof usePublishWorkflow>
