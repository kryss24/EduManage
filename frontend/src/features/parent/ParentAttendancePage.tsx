import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ChildAbsenceDto, ChildAttendanceDto } from '../../api/types/attendance'
import type { ParentChildDto } from '../../api/types/parent'
import { Alert, EmptyState } from '../../components/ui'
import { DAY_NAMES, weekday } from '../../utils/week'
import { markText, plural } from '../attendance/format'
import { StatePill } from '../attendance/StatePill'
import { hoursText } from '../timetable/lessons'
import { AbsenceReasonForm } from './AbsenceReasonForm'
import { useChildAttendanceQuery } from './hooks'
import { ParentChildSelector } from './ParentChildSelector'
import { ParentSheet, SheetLoading, SheetTitle } from './ParentSheet'
import { SchoolLabel } from './SchoolLabel'
import { useParentSchools } from './schools'
import { useActiveChild } from './useActiveChild'

/** Absences de l'enfant ; le parent peut proposer un motif si l'offre de l'école le permet. */
export function ParentAttendancePage() {
  const { query, childrenList, activeChild, selectChild } = useActiveChild()
  const { hasSeveral } = useParentSchools()
  // `?reason=` : le parent vient d'une alerte, le motif de ce jour s'ouvre tout de suite
  const reasonDay = useSearchParams()[0].get('reason')
  return (
    <ParentSheet
      tabs={
        activeChild && (
          <ParentChildSelector
            childrenList={childrenList}
            selectedStudentId={activeChild.student_id}
            onSelect={selectChild}
          />
        )
      }
    >
      {activeChild && hasSeveral && (
        <div className="mb-2">
          <SchoolLabel schoolId={activeChild.school} name={activeChild.school_name} />
        </div>
      )}
      <SheetTitle
        note={
          activeChild &&
          `${activeChild.first_name} ${activeChild.last_name}, ${activeChild.classroom_name}`
        }
      >
        Absences
      </SheetTitle>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <SheetLoading>Chargement des absences...</SheetLoading>
      ) : !activeChild ? (
        <EmptyState
          title="Aucun enfant rattaché"
          description="Aucun élève n’est rattaché à votre compte parent."
        />
      ) : (
        <ChildAttendance
          key={`${activeChild.student_id}-${reasonDay}`}
          child={activeChild}
          reasonDay={reasonDay}
        />
      )}
    </ParentSheet>
  )
}

interface ChildProps {
  child: ParentChildDto
  reasonDay: string | null
}

function ChildAttendance({ child, reasonDay }: ChildProps) {
  const query = useChildAttendanceQuery(child.student_id)
  const [openDay, setOpenDay] = useState(reasonDay)
  const [isSent, setIsSent] = useState(false)
  const data = query.data
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!data) return <SheetLoading>Chargement des absences...</SheetLoading>
  const days = [...new Set(data.absences.map((a) => a.date))].sort().reverse()
  return (
    <>
      <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-sm">
        {data.sequence !== null && <p className="font-semibold">Séquence {data.sequence}</p>}
        <p>{summary(data)}</p>
      </div>
      <p aria-live="polite" className="mt-2 text-sm font-medium text-[var(--color-success)]">
        {isSent && 'Motif envoyé à l’école.'}
      </p>
      {days.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--color-text-muted)]">
          Aucune absence ni aucun retard cette année.
        </p>
      ) : (
        <ul className="mt-2 border-t border-[var(--color-ruling)]">
          {days.map((day) => (
            <Day
              key={day}
              date={day}
              data={data}
              isOpen={openDay === day}
              onOpen={() => {
                setIsSent(false)
                setOpenDay(day)
              }}
              form={
                <AbsenceReasonForm
                  student={child.student_id}
                  date={day}
                  onClose={(sent) => {
                    setIsSent(sent)
                    setOpenDay(null)
                  }}
                />
              }
            />
          ))}
        </ul>
      )}
    </>
  )
}

/** « 5 heures d'absence, dont 2 heures non justifiées. 1 retard. » */
function summary(data: ChildAttendanceDto): string {
  if (!data.tracked) return 'Aucun appel n’a encore été fait pour cette séquence.'
  const { absent_minutes: absent, unjustified_minutes: open, late_count: late } = data
  const ending = open >= 120 ? 's' : ''
  const absences = !absent
    ? 'Aucune absence'
    : `${hoursText(absent)} d’absence, ${
        open ? `dont ${hoursText(open)} non justifiée${ending}` : 'tout est justifié'
      }`
  return `${absences}. ${late ? plural(late, 'retard') : 'Aucun retard'}.`
}

interface DayProps {
  date: string
  data: ChildAttendanceDto
  isOpen: boolean
  onOpen: () => void
  form: ReactNode
}

function Day({ date, data, isOpen, onOpen, form }: DayProps) {
  const lines = data.absences.filter((a) => a.date === date)
  const { state } = lines[0]!
  const isAbsent = lines.some((line) => line.status === 'ABSENT')
  const canExplain =
    data.can_send_reason && isAbsent && (state === 'TO_JUSTIFY' || state === 'REFUSED')
  const day = new Date(`${date}T12:00:00`)
  return (
    <li className="grid grid-cols-[4rem_1fr] border-b border-[var(--color-ruling)]">
      <p className="py-3 pr-3 text-right text-sm text-[var(--color-text-muted)]">
        <span className="block font-medium">{DAY_NAMES[weekday(date) - 1]!.slice(0, 3)}.</span>
        {day.getDate()} {day.toLocaleDateString('fr-FR', { month: 'short' })}
      </p>
      <div className="ruled-margin min-w-0 space-y-2 py-3 pl-3 text-sm">
        {lines.map((line) => (
          <p key={line.id}>
            <span className="font-bold">{line.label}</span>, {line.start_time} - {line.end_time},{' '}
            {markText(line.status, line.late_minutes)}
          </p>
        ))}
        {(isAbsent || state !== 'TO_JUSTIFY') && (
          <StatePill state={state}>{stateText(lines[0]!, data)}</StatePill>
        )}
        {canExplain && !isOpen && (
          <div>
            <button
              type="button"
              onClick={onOpen}
              className="text-action min-h-11 text-sm text-[var(--color-primary)]"
            >
              {state === 'REFUSED' ? 'Donner un autre motif' : 'Donner un motif'}
            </button>
          </div>
        )}
        {canExplain && isOpen && form}
      </div>
    </li>
  )
}

function stateText({ state, reason, date }: ChildAbsenceDto, data: ChildAttendanceDto): string {
  if (state === 'TO_JUSTIFY') return 'À justifier'
  if (state === 'PENDING') return 'Motif envoyé, en attente de l’école'
  if (state === 'ACCEPTED') return `Justifiée : ${reason}`
  const answer = data.reasons.find(
    (r) => r.status === 'REFUSED' && r.answer && r.start_date <= date && date <= r.end_date,
  )?.answer
  return answer ? `Motif refusé par l’école : ${answer}` : 'Motif refusé par l’école'
}
