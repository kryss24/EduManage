import type { ShiftDto } from '../../api/types/checkIns'
import { weekday } from '../../utils/week'
import { plural } from '../attendance/format'

/** « À l'heure », « Retard de 19 min », « Autre salle : Salle 5 » */
export function shiftText(shift: ShiftDto): string {
  switch (shift.state) {
    case 'ABSENT':
      return 'Absent'
    case 'MISSING':
      return 'Pas de pointage'
    case 'WAITING':
      return 'Pas encore arrivé'
    default: {
      const late = shift.state === 'LATE' ? `Retard de ${shift.late_minutes} min` : ''
      const room = shift.other_room ? `Autre salle : ${shift.other_room}` : ''
      return [late, room].filter(Boolean).join(', ') || 'À l’heure'
    }
  }
}

/** Ce que l'enseignant lit de sa semaine : « Matin · 07:26 · À l'heure » */
export function ownShiftText(shift: ShiftDto): string {
  if (!shift.noted_reason) {
    return [shift.label, shift.arrived_at, shiftText(shift)].filter(Boolean).join(' · ')
  }
  const state = shift.state === 'ON_TIME' ? '' : shiftText(shift)
  return [shift.label, state, `Notée par la direction : ${shift.noted_reason}`]
    .filter(Boolean)
    .join(' · ')
}

/** « Mer. 13 janv. » */
export function shortDay(iso: string): string {
  const name = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'][weekday(iso) - 1]!
  const month = new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' })
  return `${name} ${Number(iso.slice(8))} ${month}`
}

function countStates(shifts: ShiftDto[]): string {
  const elsewhere = shifts.filter((s) => s.state === 'ON_TIME' && s.other_room).length
  const count = (state: ShiftDto['state']) => shifts.filter((s) => s.state === state).length
  const waiting = count('WAITING')
  const parts: [number, string][] = [
    [count('ON_TIME') - elsewhere, 'à l’heure'],
    [count('LATE'), 'en retard'],
    [elsewhere, 'dans une autre salle'],
    [count('ABSENT'), count('ABSENT') > 1 ? 'absents' : 'absent'],
    [count('MISSING'), 'sans pointage'],
    [waiting, waiting > 1 ? 'pas encore arrivés' : 'pas encore arrivé'],
  ]
  return parts
    .filter(([number]) => number)
    .map(([number, text]) => `${number} ${text}`)
    .join(', ')
}

/** Une phrase par demi-journée, ou une pour tous les cours du jour. */
export function daySummary(shifts: ShiftDto[]): string[] {
  const halves = [
    ['Matin', 'le matin'],
    ['Après-midi', 'l’après-midi'],
  ] as const
  if (!shifts.every((shift) => halves.some(([label]) => label === shift.label))) {
    const plus = shifts.length > 1 ? 's' : ''
    return [`${shifts.length} arrivée${plus} attendue${plus} : ${countStates(shifts)}.`]
  }
  return halves.flatMap(([label, when]) => {
    const own = shifts.filter((shift) => shift.label === label)
    if (!own.length) return []
    const expected = `${plural(own.length, 'enseignant')} attendu${own.length > 1 ? 's' : ''}`
    return [`${expected} ${when} : ${countStates(own)}.`]
  })
}

/** « 7 arrivées à l'heure, 1 retard, 1 sans pointage. » */
export function monthSummary(shifts: ShiftDto[]): string {
  const count = (state: ShiftDto['state']) => shifts.filter((s) => s.state === state).length
  return [
    `${plural(count('ON_TIME'), 'arrivée')} à l’heure`,
    count('LATE') && plural(count('LATE'), 'retard'),
    count('ABSENT') && plural(count('ABSENT'), 'absence'),
    count('MISSING') && `${count('MISSING')} sans pointage`,
  ]
    .filter(Boolean)
    .join(', ')
    .concat('.')
}
