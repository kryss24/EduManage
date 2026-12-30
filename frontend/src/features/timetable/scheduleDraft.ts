import type {
  ListedRoomDto,
  PeriodDto,
  ScheduleSettingsDto,
  ScheduleSettingsInput,
} from '../../api/types/timetable'

/** Une ligne ajoutée n'a pas encore d'identifiant du serveur. */
const NEW = 'new-'
export const newId = () => `${NEW}${crypto.randomUUID()}`
const withoutNewId = <T extends { id: string }>({ id, ...rest }: T) =>
  id.startsWith(NEW) ? rest : { id, ...rest }

export const byStart = (a: PeriodDto, b: PeriodDto) => a.start_time.localeCompare(b.start_time)

/** Remplace la ligne, ou l'ajoute à la fin. */
export const put = <T extends { id: string }>(rows: T[], row: T) =>
  rows.some(({ id }) => id === row.id)
    ? rows.map((other) => (other.id === row.id ? row : other))
    : [...rows, row]

const changedRows = <T extends { id: string }>(saved: T[], draft: T[]) =>
  draft.filter((row) => {
    const before = saved.find(({ id }) => id === row.id)
    return !before || (Object.keys(row) as (keyof T)[]).some((key) => row[key] !== before[key])
  })

/** Ce qui diffère du serveur, ou `null` si rien n'a changé. */
export function scheduleChanges(
  saved: ScheduleSettingsDto,
  draft: ScheduleSettingsDto,
): ScheduleSettingsInput | null {
  const periods = changedRows(saved.periods, draft.periods).map(withoutNewId)
  const rooms = changedRows(saved.rooms, draft.rooms)
    .map(({ id, name, capacity, is_active }) => ({ id, name, capacity, is_active }))
    .map(withoutNewId)
  const deleted = saved.periods
    .map(({ id }) => id)
    .filter((id) => !draft.periods.some((period) => period.id === id))
  const input: ScheduleSettingsInput = {
    ...(String(saved.school_days) !== String(draft.school_days) && {
      school_days: draft.school_days,
    }),
    ...(periods.length > 0 && { periods }),
    ...(deleted.length > 0 && { deleted_periods: deleted }),
    ...(rooms.length > 0 && { rooms }),
  }
  return Object.keys(input).length > 0 ? input : null
}

/** Refus visible dès la saisie de la ligne ; le serveur contrôle le reste. */
export function periodProblem(period: PeriodDto, periods: PeriodDto[]): string | null {
  if (period.end_time <= period.start_time) return 'La fin doit venir après le début.'
  const clash = periods.find(
    (other) =>
      other.id !== period.id &&
      other.start_time < period.end_time &&
      other.end_time > period.start_time,
  )
  if (!clash) return null
  return `Ces heures chevauchent « ${clash.name} » (${clash.start_time} - ${clash.end_time}).`
}

export function roomProblem(room: ListedRoomDto, rooms: ListedRoomDto[]): string | null {
  const isTaken = rooms.some(
    ({ id, name }) => id !== room.id && name.toLowerCase() === room.name.toLowerCase(),
  )
  return isTaken ? 'Une salle porte déjà ce nom.' : null
}
