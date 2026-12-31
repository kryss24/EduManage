import { useState } from 'react'
import { isRefused } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import type { TeacherLessonDto, WeekDto } from '../../api/types/timetable'
import { Alert } from '../../components/ui'
import { longDay, nextSchoolDate, toIsoDate } from '../../utils/week'
import { TodayRollCalls } from '../attendance/TodayRollCalls'
import { CheckInCard } from '../checkins/CheckInCard'
import { OfflineLessons } from '../offline/OfflineLessons'
import { useOfflineRecords, useOfflineWeek } from '../offline/useOfflineAttendance'
import { useIsOnline } from '../offline/useOfflineGrids'
import { WaitingRecords } from '../offline/WaitingRecords'
import { DayAgenda } from './DayAgenda'
import { useMyWeekQuery } from './hooks'
import { useClock } from './useClock'
import { changeText, hoursOf, isTaught, totalHours } from './lessons'

/** Cours de l'enseignant connecté. Consultation seule. */
export function MyLessonsPage() {
  const [date, setDate] = useState(nextSchoolDate)
  const query = useMyWeekQuery(date)
  const week = query.data
  const kept = useOfflineWeek()
  const isOnline = useIsOnline()
  const hasUnsent = useOfflineRecords().some((record) => record.state !== 'SENT')
  if (kept && (!isOnline || (query.isError && !isRefused(query.error)))) {
    return <OfflineLessons kept={kept} />
  }
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Mes cours</h1>
        <p className="text-sm text-[var(--color-text-muted)] first-letter:uppercase">
          {longDay(toIsoDate(new Date()))}
        </p>
      </div>
      {hasUnsent && <WaitingRecords />}
      <Now />
      <CheckInCard />
      <TodayRollCalls />
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !week ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement de vos cours...
        </p>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <DayAgenda
            week={week}
            date={date}
            onChange={setDate}
            freeText="Libre"
            noteOf={(lesson) =>
              lesson.is_substitute ? `Vous remplacez ${lesson.teacher_name}` : changeText(lesson)
            }
            renderDetail={(lesson) =>
              [lesson.classroom_name, lesson.room_name].filter(Boolean).join(' · ')
            }
          />
          <p className="mt-4 text-sm font-medium">
            {totalHours(week.lessons.filter(isTaught), week.periods)} de cours cette semaine
          </p>
        </div>
      )}
    </div>
  )
}

function findNow(week: WeekDto<TeacherLessonDto>, today: string, time: string) {
  const lessons = week.lessons
    .filter((lesson) => lesson.date === today && isTaught(lesson))
    .map((lesson) => ({ lesson, period: week.periods.find((p) => p.id === lesson.period)! }))
  return {
    current: lessons.find((l) => l.period.start_time <= time && time < l.period.end_time),
    next: lessons.find((l) => l.period.start_time > time),
  }
}

/** Le cours du moment et le suivant, quel que soit le jour affiché dessous. */
function Now() {
  const { today, time } = useClock()
  const week = useMyWeekQuery(today).data
  if (!week) return null
  const { current, next } = findNow(week, today, time)
  if (!current && !next) return null
  return (
    <section
      aria-label="Maintenant"
      className="rounded-xl border border-[var(--color-primary)] bg-[var(--color-surface)] p-4"
    >
      <h2 className="inline-block rounded-full bg-[var(--color-primary)] px-2.5 py-0.5 text-xs font-bold tracking-wide text-white uppercase">
        Maintenant
      </h2>
      {current ? (
        <>
          <p className="mt-2 text-lg font-bold">
            {current.lesson.subject_name}, {current.lesson.classroom_name}
          </p>
          <p className="text-sm text-[var(--color-text-muted)]">
            {[hoursOf(current.period), current.lesson.room_name].filter(Boolean).join(', ')}
          </p>
        </>
      ) : (
        <p className="mt-2 text-lg font-bold">Pas de cours</p>
      )}
      {next && (
        <p className="mt-3 border-t border-[var(--color-ruling)] pt-3 text-sm">
          Ensuite : {next.lesson.subject_name}, {next.lesson.classroom_name} à{' '}
          {next.period.start_time}
        </p>
      )}
    </section>
  )
}
