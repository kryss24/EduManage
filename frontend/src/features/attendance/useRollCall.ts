import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { isRefused } from '../../api/client'
import { queryKeys } from '../../api/queryKeys'
import { closeRollCall } from '../../api/resources/attendance'
import type { RollCallInput, RollCallSheetDto, RollCallTarget } from '../../api/types/attendance'
import { useAuth } from '../../auth'
import { createIdempotencyKey } from '../../utils/idempotencyKey'
import { deleteDraft, loadDraft, saveDraft } from '../offline/drafts'
import { newRecord, saveRecord, type OfflineRecord } from '../offline/records'
import { useOfflineRecords, useOfflineWeek } from '../offline/useOfflineAttendance'
import { useIsOnline } from '../offline/useOfflineGrids'
import { loadWeek, type OfflineWeek } from '../offline/week'
import { useClock } from '../timetable/useClock'
import { hasBegun } from './format'
import { useRollCallSheetQuery } from './hooks'
import { EMPTY_DRAFT, type RollDraft } from './rollDraft'

export const isSameCall = (record: OfflineRecord, target: RollCallTarget) =>
  record.kind === 'ROLL_CALL' &&
  record.body.classroom === target.classroom &&
  record.body.date === target.date &&
  record.body.start_time === target.start_time

function sheetFromWeek(kept: OfflineWeek, target: RollCallTarget): RollCallSheetDto | undefined {
  const { week, offset } = kept
  const slot = week.slots.find(
    (s) =>
      s.classroom.id === target.classroom &&
      s.date === target.date &&
      s.start_time === target.start_time,
  )
  const pupils = week.classrooms.find((c) => c.id === target.classroom)?.pupils
  if (!slot || !pupils) return undefined
  return {
    slot: { ...slot, started: hasBegun(slot, week.opens_before, offset) },
    late_after_minutes: week.late_after_minutes,
    server_time: new Date(Date.now() + offset).toISOString(),
    pupils: pupils.map((pupil) => ({
      ...pupil,
      status: 'PRESENT',
      late_minutes: 0,
      read_at: null,
      without_card: false,
    })),
    corrections: [],
  }
}

/** Feuille d'appel du serveur, ou celle gardée dans le téléphone quand le réseau manque. */
export function useRollCallSheet(target: RollCallTarget) {
  const query = useRollCallSheetQuery(target)
  const kept = useOfflineWeek()
  const record = useOfflineRecords().find(
    (item) => item.state !== 'REFUSED' && isSameCall(item, target),
  )
  const isOnline = useIsOnline()
  // L'appel s'ouvre avec l'heure, même sans réseau
  useClock()
  const isCut = !isOnline || (query.isError && !isRefused(query.error))
  const found = query.data ?? (isCut && kept ? sheetFromWeek(kept, target) : undefined)
  const sheet = found && {
    ...found,
    pupils: found.pupils.map((pupil) => ({
      ...pupil,
      photo_url: pupil.photo_url && (kept?.photos[pupil.photo_url] ?? pupil.photo_url),
    })),
  }
  return {
    sheet,
    error: query.error,
    kept,
    /** Appel fait ici et pas encore reçu par l'école */
    record: sheet?.slot.id ? undefined : record,
    isMissing: !sheet && !isOnline && kept !== undefined,
  }
}

/** Appel en cours, gardé dans le téléphone à chaque geste. `null` pendant la lecture. */
export function useRollDraft(target: RollCallTarget) {
  const owner = useAuth().user!.id
  const key = [owner, target.classroom, target.date, target.start_time].join(':')
  const [draft, setDraft] = useState<RollDraft | null>(null)
  useEffect(() => {
    let active = true
    loadDraft<RollDraft>(key)
      .catch(() => null)
      .then((saved) => active && setDraft(saved ?? EMPTY_DRAFT))
    return () => {
      active = false
    }
  }, [key])

  const change = (update: (current: RollDraft) => RollDraft) =>
    setDraft((current) => {
      const next = update(current ?? EMPTY_DRAFT)
      saveDraft(key, owner, next).catch(() => undefined)
      return next
    })
  return { draft, change, forget: () => deleteDraft(key).catch(() => undefined) }
}

/** Envoie l'appel, ou le garde dans le téléphone si le réseau ne répond pas. */
export function useFinishRollCall(shown: OfflineWeek | null | undefined) {
  const queryClient = useQueryClient()
  const { user, effectiveSchoolId } = useAuth()
  const [id] = useState(createIdempotencyKey)
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ body, text }: { body: RollCallInput; text: string }) => {
      const kept = shown ?? (await loadWeek(user!.id, effectiveSchoolId!).catch(() => null))
      const at = new Date(Date.now() + (kept?.offset ?? 0)).toISOString()
      const keep = async (state: OfflineRecord['state']) => {
        if (!kept) return
        const { owner, school, offset } = kept
        await saveRecord(
          newRecord({ id, owner, school, offset, at, text, kind: 'ROLL_CALL', body }, state),
        )
      }
      try {
        await closeRollCall(body, id)
      } catch (error) {
        if (!kept || isRefused(error)) throw error
        return keep('WAITING')
      }
      await keep('SENT').catch(() => undefined)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.attendance(effectiveSchoolId) })
    },
  })
}
