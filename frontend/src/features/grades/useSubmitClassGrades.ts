import type { UseMutationResult } from '@tanstack/react-query'
import { useState } from 'react'
import { getHumanErrorMessage, extractMissingGradeItems } from '../../api/errors'
import type {
  GradeWorkflowMissingSubjectDto,
  GradeWorkflowDetailDto,
  GradeWorkflowTargetInput,
} from '../../api/types/grades'

interface SubmitClassGradesParams {
  effectiveSequenceId: string
  submitWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowTargetInput,
    unknown
  >
}

/** Soumission des notes d’une classe pour validation. */
export function useSubmitClassGrades({
  effectiveSequenceId,
  submitWorkflow,
}: SubmitClassGradesParams) {
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [missingItems, setMissingItems] = useState<GradeWorkflowMissingSubjectDto[]>([])

  const handleSubmitClassGrades = async (targetClassroomId: string, targetClassName: string) => {
    if (!effectiveSequenceId) return
    setSubmitFeedback(null)
    setSubmitError(null)
    setMissingItems([])
    try {
      await submitWorkflow.mutateAsync({
        classroom: targetClassroomId,
        sequence: effectiveSequenceId,
      })
      setSubmitFeedback(
        `Les notes de ${targetClassName} ont été soumises pour validation par l’administration.`,
      )
    } catch (err) {
      setSubmitError(getHumanErrorMessage(err))
      setMissingItems(extractMissingGradeItems(err))
    }
  }

  return {
    submitFeedback,
    setSubmitFeedback,
    submitError,
    setSubmitError,
    setMissingItems,
    missingItems,
    handleSubmitClassGrades,
  }
}

export type SubmitClassGrades = ReturnType<typeof useSubmitClassGrades>
