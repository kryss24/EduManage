import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  GuardianRelationship,
  StudentDetailDto,
  StudentGuardianDto,
  AttachGuardianInput,
} from '../../api/types/students'
import { useGuardiansQuery } from './hooks'

interface GuardianFormParams {
  canWrite: boolean
  student: StudentDetailDto | undefined
  setGuardianError: Dispatch<SetStateAction<string | null>>
  attachGuardian: UseMutationResult<
    StudentGuardianDto,
    Error,
    { studentId: string; payload: AttachGuardianInput },
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
}

/** Rattachement d’un tuteur, nouveau ou déjà connu. */
export function useGuardianForm({
  canWrite,
  student,
  setGuardianError,
  attachGuardian,
  setFeedback,
}: GuardianFormParams) {
  const [attachOpen, setAttachOpen] = useState(false)
  const [attachMode, setAttachMode] = useState<'new' | 'existing'>('new')
  const [selectedGuardianId, setSelectedGuardianId] = useState('')
  const [gFirstName, setGFirstName] = useState('')
  const [gLastName, setGLastName] = useState('')
  const [gPhone, setGPhone] = useState('')
  const [gEmail, setGEmail] = useState('')
  const [gRelationship, setGRelationship] = useState<GuardianRelationship>('MOTHER')

  const guardiansQuery = useGuardiansQuery({ page_size: 100 }, attachOpen && canWrite)
  const availableExistingGuardians = (guardiansQuery.data?.results ?? []).filter(
    (g) => !student?.guardians.some((linked) => linked.guardian_id === g.id),
  )

  const handleAttachGuardian = async (event: FormEvent) => {
    event.preventDefault()
    if (!student) return
    setGuardianError(null)
    try {
      await attachGuardian.mutateAsync({
        studentId: student.id,
        payload:
          attachMode === 'existing'
            ? { guardian_id: selectedGuardianId, relationship: gRelationship }
            : {
                first_name: gFirstName.trim(),
                last_name: gLastName.trim(),
                phone: gPhone.trim(),
                email: gEmail.trim() || undefined,
                relationship: gRelationship,
              },
      })
      setFeedback('Le tuteur a été rattaché à cet élève.')
      setAttachOpen(false)
      setGFirstName('')
      setGLastName('')
      setGPhone('')
      setGEmail('')
      setSelectedGuardianId('')
    } catch (err) {
      setGuardianError(getHumanErrorMessage(err))
    }
  }

  return {
    setAttachOpen,
    attachOpen,
    handleAttachGuardian,
    attachMode,
    setAttachMode,
    selectedGuardianId,
    setSelectedGuardianId,
    availableExistingGuardians,
    gFirstName,
    setGFirstName,
    gLastName,
    setGLastName,
    gPhone,
    setGPhone,
    gEmail,
    setGEmail,
    gRelationship,
    setGRelationship,
  }
}

export type GuardianForm = ReturnType<typeof useGuardianForm>
