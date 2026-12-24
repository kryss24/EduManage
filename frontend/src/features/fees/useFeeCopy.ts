import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  FeeClassroomOverviewDto,
  FeeCopyResponseDto,
  FeeCopyInput,
} from '../../api/types/fees'

interface FeeCopyParams {
  classrooms: FeeClassroomOverviewDto[]
  selectedClassroom: FeeClassroomOverviewDto | undefined
  copyConfigs: UseMutationResult<FeeCopyResponseDto, Error, FeeCopyInput, unknown>
  setFeedback: Dispatch<SetStateAction<string | null>>
}

/** Copie du barème vers d’autres classes. */
export function useFeeCopy({
  classrooms,
  selectedClassroom,
  copyConfigs,
  setFeedback,
}: FeeCopyParams) {
  const [copyOpen, setCopyOpen] = useState(false)
  const [copyTargets, setCopyTargets] = useState<string[]>([])
  const [copyOverwrite, setCopyOverwrite] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const otherClassrooms = classrooms.filter(
    (c) => selectedClassroom && c.classroom !== selectedClassroom.classroom,
  )

  const handleOpenCopy = () => {
    setCopyTargets([])
    setCopyOverwrite(false)
    setCopyError(null)
    setCopyOpen(true)
  }

  const handleCopySubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedClassroom || copyTargets.length === 0) return
    setCopyError(null)
    try {
      const res = await copyConfigs.mutateAsync({
        source_classroom: selectedClassroom.classroom,
        target_classrooms: copyTargets,
        overwrite: copyOverwrite,
      })
      setCopyOpen(false)
      setFeedback(
        `Configuration copiée vers ${res.copied_count} classe${res.copied_count > 1 ? 's' : ''}.`,
      )
    } catch (err) {
      setCopyError(getHumanErrorMessage(err))
    }
  }

  return {
    otherClassrooms,
    handleOpenCopy,
    copyOpen,
    setCopyOpen,
    handleCopySubmit,
    copyError,
    copyTargets,
    setCopyTargets,
    copyOverwrite,
    setCopyOverwrite,
  }
}

export type FeeCopy = ReturnType<typeof useFeeCopy>
