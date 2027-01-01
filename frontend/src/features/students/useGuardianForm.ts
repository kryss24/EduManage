import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  GuardianInput,
  GuardianRelationship,
  StudentDetailDto,
  StudentGuardianDto,
  AttachGuardianInput,
} from '../../api/types/students'
import { wantsInvitation } from '../invitations/guardianInvitation'
import { useParentAccountsAllowed } from '../settings/schoolSettingsHooks'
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

  // `undefined` : la direction n'a pas touché à la case
  const [invite, setInvite] = useState<boolean>()

  const canInvite = useParentAccountsAllowed()
  const guardiansQuery = useGuardiansQuery({ page_size: 100 }, attachOpen && canWrite)
  const availableExistingGuardians = (guardiansQuery.data?.results ?? []).filter(
    (g) => !student?.guardians.some((linked) => linked.guardian_id === g.id),
  )

  const selected = availableExistingGuardians.find((g) => g.id === selectedGuardianId)
  const invited: GuardianInput | undefined =
    attachMode === 'existing'
      ? selected && { ...selected, guardian_id: selected.id, create_account: invite }
      : { last_name: gLastName, phone: gPhone, email: gEmail, create_account: invite }
  const createAccount = Boolean(canInvite && invited && wantsInvitation(invited))

  const chooseMode = (mode: 'new' | 'existing') => {
    setAttachMode(mode)
    setInvite(undefined)
  }

  const handleAttachGuardian = async (event: FormEvent) => {
    event.preventDefault()
    if (!student) return
    setGuardianError(null)
    try {
      const { email, warnings = [] } = await attachGuardian.mutateAsync({
        studentId: student.id,
        payload:
          attachMode === 'existing'
            ? {
                guardian_id: selectedGuardianId,
                relationship: gRelationship,
                create_account: createAccount,
              }
            : {
                first_name: gFirstName.trim(),
                last_name: gLastName.trim(),
                phone: gPhone.trim(),
                email: gEmail.trim() || undefined,
                relationship: gRelationship,
                create_account: createAccount,
              },
      })
      const sent =
        createAccount && warnings.length === 0
          ? ` Un e-mail part à ${email}, sauf s’il y a déjà un compte.`
          : ''
      setFeedback(['Le tuteur a été rattaché à cet élève.' + sent, ...warnings].join(' '))
      setInvite(undefined)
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
    canInvite,
    invited,
    createAccount,
    setInvite,
    setAttachOpen,
    attachOpen,
    handleAttachGuardian,
    attachMode,
    chooseMode,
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
