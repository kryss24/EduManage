import type { UseMutationResult } from '@tanstack/react-query'
import { useRef, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { ApiError } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  GradeGridDto,
  GradeGridSaveResponseDto,
  GradeGridSaveInput,
  GradeGridRowDto,
} from '../../api/types/grades'
import type { AuthUser } from '../../types/auth'
import { countPending, type OfflineGrid } from '../offline/db'
import { addEdits, syncPending } from '../offline/sync'
import type { GridDraftEntry } from './entryAdapter'
import { createIdempotencyKey } from '../../utils/idempotencyKey'

interface SaveGradeGridParams {
  grid: GradeGridDto | undefined
  saveMutation: UseMutationResult<
    GradeGridSaveResponseDto,
    Error,
    { payload: GradeGridSaveInput; idempotencyKey: string },
    unknown
  >
  rows: GradeGridRowDto[]
  drafts: { [x: string]: GridDraftEntry }
  setSaveError: Dispatch<SetStateAction<string | null>>
  localKey: string
  setDraftOverridesByGrid: Dispatch<SetStateAction<Record<string, Record<string, GridDraftEntry>>>>
  gridKey: string
  setFeedback: Dispatch<SetStateAction<string | null>>
  user: AuthUser | null
  localGrid: OfflineGrid | undefined
  isOnline: boolean
}

/** Enregistrement de la grille, en ligne ou sur l’appareil. */
export function useSaveGradeGrid({
  grid,
  saveMutation,
  rows,
  drafts,
  setSaveError,
  localKey,
  setDraftOverridesByGrid,
  gridKey,
  setFeedback,
  user,
  localGrid,
  isOnline,
}: SaveGradeGridParams) {
  const submitLockRef = useRef(false)
  const idempotencyKeyRef = useRef<string | null>(null)
  /** Une saisie modifiée est un nouvel enregistrement : elle doit porter une nouvelle clé. */
  const forgetKey = () => {
    idempotencyKeyRef.current = null
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!grid || !grid.can_edit) return
    if (submitLockRef.current || saveMutation.isPending) return

    const dirtyValidEntries = rows
      .map((r) => ({ row: r, draft: drafts[r.student] }))
      .filter((item) => item.draft && item.draft.dirty && !item.draft.clientError)

    const clientErrorCount = Object.values(drafts).filter((d) => Boolean(d.clientError)).length

    if (dirtyValidEntries.length === 0) {
      if (clientErrorCount > 0) {
        setSaveError('Corrigez les notes invalides surlignées avant d’enregistrer.')
      }
      return
    }

    const saveOnDevice = async () => {
      await addEdits(
        localKey,
        dirtyValidEntries.map((item) => ({ student: item.row.student, value: item.draft!.value })),
      )
      setDraftOverridesByGrid((prev) => {
        const nextGrid = { ...(prev[gridKey] ?? {}) }
        dirtyValidEntries.forEach((item) => delete nextGrid[item.row.student])
        return { ...prev, [gridKey]: nextGrid }
      })
      idempotencyKeyRef.current = null
      const count = dirtyValidEntries.length
      setFeedback(
        `${count} note${count > 1 ? 's gardées' : ' gardée'} sur cet appareil. ${
          count > 1 ? 'Elles partiront' : 'Elle partira'
        } au retour du réseau.`,
      )
      if (user && navigator.onLine) void syncPending(user.id, { force: true })
    }

    submitLockRef.current = true
    setSaveError(null)
    setFeedback(null)
    // Des notes attendent déjà : on passe par la même file pour garder l'ordre
    if (localGrid && (!isOnline || countPending(localGrid) > 0)) {
      try {
        await saveOnDevice()
      } catch (err) {
        setSaveError(getHumanErrorMessage(err))
      } finally {
        submitLockRef.current = false
      }
      return
    }
    const key = idempotencyKeyRef.current ?? createIdempotencyKey('grade')
    idempotencyKeyRef.current = key

    try {
      const response = await saveMutation.mutateAsync({
        payload: {
          subject: grid.subject.id,
          sequence: grid.sequence.id,
          grades: dirtyValidEntries.map((item) => ({
            student: item.row.student,
            value: item.draft!.value,
          })),
        },
        idempotencyKey: key,
      })

      const resultByStudent = new Map(response.results.map((r) => [r.student, r]))
      setDraftOverridesByGrid((prev) => {
        const nextGrid = { ...(prev[gridKey] ?? {}) }
        for (const item of dirtyValidEntries) {
          const outcome = resultByStudent.get(item.row.student)
          const cur = nextGrid[item.row.student]
          if (!cur || !outcome) continue
          if (outcome.status === 'saved') {
            delete nextGrid[item.row.student]
          } else {
            nextGrid[item.row.student] = {
              ...cur,
              dirty: true,
              serverError: outcome.error ?? 'Erreur lors de l’enregistrement.',
            }
          }
        }
        return { ...prev, [gridKey]: nextGrid }
      })

      if (response.error_count === 0 && clientErrorCount === 0) {
        idempotencyKeyRef.current = null
        setFeedback(
          `${response.saved_count} note${response.saved_count > 1 ? 's' : ''} enregistrée${response.saved_count > 1 ? 's' : ''} avec succès.`,
        )
      } else {
        setSaveError(
          `${response.saved_count} note(s) enregistrée(s), mais ${
            response.error_count + clientErrorCount
          } ligne(s) reste(nt) en erreur et modifiable(s).`,
        )
      }
    } catch (err) {
      if (localGrid && !(err instanceof ApiError)) await saveOnDevice()
      else setSaveError(getHumanErrorMessage(err))
    } finally {
      submitLockRef.current = false
    }
  }

  return { forgetKey, handleSave }
}
