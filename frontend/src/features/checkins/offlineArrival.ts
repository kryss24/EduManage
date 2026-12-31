import { ApiError } from '../../api/client'
import type { MyCheckInDto, ShiftDto } from '../../api/types/checkIns'
import { createIdempotencyKey } from '../../utils/idempotencyKey'
import { toIsoDate } from '../../utils/week'
import { clock, hasBegun } from '../attendance/format'
import { newRecord, saveRecord, type OfflineRecord } from '../offline/records'
import type { OfflineWeek } from '../offline/week'

/** L'arrivée à noter maintenant, sinon la prochaine, d'après la semaine gardée ici. */
function currentShift({ week, offset }: OfflineWeek) {
  const now = new Date(Date.now() + offset)
  const time = now.toTimeString().slice(0, 5)
  const left = week.check_in.shifts.filter((s) => s.date === toIsoDate(now) && s.end_time > time)
  const opened = left.filter((s) => hasBegun(s, week.check_in.opens_before, offset)).at(-1)
  return { next: opened ?? left[0] ?? null, open: Boolean(opened) }
}

export function mineFromWeek(kept: OfflineWeek): MyCheckInDto {
  const { week } = kept
  const { next, open } = currentShift(kept)
  const slot =
    next &&
    week.slots.find(
      (s) =>
        s.date === next.date &&
        !s.id &&
        s.start_time < next.end_time &&
        next.start_time < s.end_time &&
        hasBegun(s, week.opens_before, kept.offset),
    )
  return {
    active: week.check_in.active,
    open,
    next,
    lesson: null,
    roll_call: slot
      ? { classroom: slot.classroom, date: slot.date, start_time: slot.start_time }
      : null,
    week: [],
  }
}

/** Arrivée gardée ici et qui couvre cette demi-journée ou ce cours. */
export const arrivalKeptFor = (records: OfflineRecord[], shift: ShiftDto) =>
  records.find(
    (record) =>
      record.kind === 'ARRIVAL' &&
      record.state === 'WAITING' &&
      record.text.startsWith(arrivalLabel(shift)) &&
      toIsoDate(new Date(record.at)) === shift.date,
  )

const arrivalLabel = (shift: ShiftDto) => `Mon arrivée, ${shift.label} ${shift.start_time},`

/** Sans réseau, le téléphone écarte seulement ce qui ne peut pas être le QR d'une salle. */
export async function keepArrival(kept: OfflineWeek, code: string): Promise<void> {
  const { next, open } = currentShift(kept)
  const isPupil = kept.week.classrooms.some((c) => c.pupils.some((p) => p.card_code === code))
  if (!next || !open || isPupil || !/^[0-9a-f-]{32,36}$/i.test(code)) {
    throw new ApiError("Ce QR n'est pas celui d'une salle de l'école.", 409, null, 'room_qr_unknown')
  }
  const at = new Date(Date.now() + kept.offset).toISOString()
  const { owner, school, offset } = kept
  const text = `${arrivalLabel(next)} scannée à ${clock(at)}`
  const id = createIdempotencyKey()
  await saveRecord(newRecord({ id, owner, school, offset, at, text, kind: 'ARRIVAL', body: { code } }))
}
