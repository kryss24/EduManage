import type { LessonDto, PeriodDto, TeacherLessonDto } from '../../api/types/timetable'
import { longDay } from '../../utils/week'

export const hoursOf = ({ start_time, end_time }: PeriodDto) => `${start_time} - ${end_time}`

/** Le cours n'a pas lieu à cette place. */
export const isOff = ({ status }: LessonDto) => status === 'CANCELLED' || status === 'MOVED_AWAY'

/** Ce qui change par rapport à la semaine habituelle, ou `null`. */
export function changeText(lesson: LessonDto): string | null {
  switch (lesson.status) {
    case 'CANCELLED':
      return 'Annulé'
    case 'REPLACED':
      return `Remplacé par ${lesson.substitute_name}`
    case 'MOVED_AWAY':
      return `Déplacé au ${longDay(lesson.other_date!)} à ${lesson.other_time}`
    case 'MOVED_HERE':
      return `Prévu le ${longDay(lesson.other_date!)} à ${lesson.other_time}`
    default:
      return null
  }
}

/** Cours donnés par l'enseignant connecté : ni annulés, ni confiés à un collègue. */
export const isTaught = (lesson: TeacherLessonDto) =>
  !isOff(lesson) && (lesson.status !== 'REPLACED' || lesson.is_substitute)

const minutes = (time: string) => {
  const [hours, rest] = time.split(':').map(Number)
  return hours! * 60 + rest!
}

/** « 18 heures », « 1 heure », « 4 h 30 ». */
export function hoursText(total: number): string {
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (rest) return `${hours} h ${String(rest).padStart(2, '0')}`
  return `${hours} ${hours > 1 ? 'heures' : 'heure'}`
}

export function totalHours(lessons: LessonDto[], periods: PeriodDto[]): string {
  const total = lessons.reduce((sum, lesson) => {
    const period = periods.find((p) => p.id === lesson.period)
    return period ? sum + minutes(period.end_time) - minutes(period.start_time) : sum
  }, 0)
  return hoursText(total)
}
