import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentChildDto } from '../../api/types/parent'
import type { LessonDto, WeekDto } from '../../api/types/timetable'
import { Alert, EmptyState } from '../../components/ui'
import { nextSchoolDate } from '../../utils/week'
import { DayAgenda } from '../timetable/DayAgenda'
import { isOff } from '../timetable/lessons'
import { useChildWeekQuery } from './hooks'
import { ParentChildSelector } from './ParentChildSelector'
import { ParentSheet, SheetLoading, SheetTitle } from './ParentSheet'
import { SchoolLabel } from './SchoolLabel'
import { useParentSchools } from './schools'
import { useActiveChild } from './useActiveChild'

/** Consultation seule : ni impression ni téléchargement. */
export function ParentTimetablePage() {
  const { query, childrenList, activeChild, selectChild } = useActiveChild()
  const { hasSeveral } = useParentSchools()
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
        Emploi du temps
      </SheetTitle>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <SheetLoading>Chargement de l’emploi du temps...</SheetLoading>
      ) : !activeChild ? (
        <EmptyState
          title="Aucun enfant rattaché"
          description="Aucun élève n’est rattaché à votre compte parent."
        />
      ) : (
        <ChildWeek key={activeChild.student_id} child={activeChild} />
      )}
    </ParentSheet>
  )
}

function ChildWeek({ child }: { child: ParentChildDto }) {
  const [date, setDate] = useState(nextSchoolDate)
  const query = useChildWeekQuery(child.student_id, date)
  const week = query.data
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!week) return <SheetLoading>Chargement de l’emploi du temps...</SheetLoading>
  const end = endOfDay(week, date)
  return (
    <div className="mt-4">
      <DayAgenda
        week={week}
        date={date}
        onChange={setDate}
        renderDetail={(lesson) =>
          [lesson.status !== 'REPLACED' && lesson.teacher_name, lesson.room_name]
            .filter(Boolean)
            .join(' · ')
        }
      />
      {end && <p className="mt-4 text-center text-sm font-medium">Fin des cours à {end}</p>}
    </div>
  )
}

/** Fin du dernier cours qui a vraiment lieu. */
function endOfDay(week: WeekDto, date: string): string | undefined {
  const held = (lesson: LessonDto) => lesson.date === date && !isOff(lesson)
  const periods = new Set(week.lessons.filter(held).map((lesson) => lesson.period))
  return week.periods.filter((p) => periods.has(p.id)).at(-1)?.end_time
}
