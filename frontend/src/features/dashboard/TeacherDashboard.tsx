import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { TeacherDashboardClassroomDto, TeacherDashboardDto } from '../../api/types/dashboards'
import { useAuth } from '../../auth'
import {
  Alert,
  DividerTabs,
  EmptyState,
  ProgressLine,
  StatusText,
  SummaryStrip,
} from '../../components/ui'
import { formatGradeNumber, GRADE_WORKFLOW_LABELS } from '../../utils/gradeCalculations'
import { ChartFigure } from './ChartFigure'
import { useTeacherDashboardQuery } from './hooks'
import { TrendSketch } from './TrendSketch'

function formatDay(isoDate: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Cahier de l'enseignant : d'abord ce qu'il reste à saisir. */
export function TeacherDashboard() {
  const { user } = useAuth()
  const query = useTeacherDashboardQuery()
  const data = query.data

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl">Bonjour {user?.first_name}</h1>
        {data?.sequence && (
          <p className="text-sm text-[var(--color-text-muted)]">
            Séquence {data.sequence.number}, du {formatDay(data.sequence.start_date)} au{' '}
            {formatDay(data.sequence.end_date)}
          </p>
        )}
      </div>

      {query.isError ? (
        <Alert variant="danger">
          {getHumanErrorMessage(query.error)}{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void query.refetch()}
          >
            Réessayer
          </button>
        </Alert>
      ) : !data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement de votre tableau de bord...
        </p>
      ) : data.classrooms.length === 0 ? (
        <EmptyState
          title="Aucune classe affectée"
          description="La direction ne vous a pas encore affecté de classe pour cette année."
        />
      ) : (
        <TeacherSheets data={data} />
      )}
    </div>
  )
}

function TeacherSheets({ data }: { data: TeacherDashboardDto }) {
  const [classroomId, setClassroomId] = useState('')
  const classroom = data.classrooms.find((c) => c.classroom === classroomId) ?? data.classrooms[0]!
  const progress =
    data.expected_count > 0 ? Math.round((data.entered_count / data.expected_count) * 100) : 0

  return (
    <>
      <SummaryStrip
        framed
        items={[
          { label: 'Mes classes', value: data.classrooms_count },
          { label: 'Mes élèves', value: data.students_count },
          {
            label: 'Saisie de la séquence',
            value: `${progress} %`,
            progress,
            note: `${data.entered_count} notes sur ${data.expected_count}`,
          },
        ]}
      />
      <DividerTabs
        label="Mes classes"
        tabs={data.classrooms.map((c) => ({ id: c.classroom, label: c.classroom_name }))}
        active={classroom.classroom}
        onChange={setClassroomId}
      >
        <div className="grid gap-8 lg:grid-cols-2 [&>*]:min-w-0">
          <GradesToEnter classroom={classroom} sequenceId={data.sequence?.id ?? null} />
          <SubjectTrends key={classroom.classroom} classroom={classroom} />
        </div>
      </DividerTabs>
    </>
  )
}

function GradesToEnter({
  classroom,
  sequenceId,
}: {
  classroom: TeacherDashboardClassroomDto
  sequenceId: string | null
}) {
  const isOpen = classroom.workflow_status === 'OPEN'

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="font-cursive text-lg leading-loose text-[var(--color-brand-navy)]">
          Notes à saisir
        </h2>
        {!isOpen && (
          <StatusText tone={classroom.workflow_status === 'SUBMITTED' ? 'info' : 'success'}>
            {GRADE_WORKFLOW_LABELS[classroom.workflow_status]}
          </StatusText>
        )}
      </div>
      {classroom.subjects.length === 0 || !sequenceId ? (
        <p className="py-3 text-sm text-[var(--color-text-muted)]">
          {sequenceId
            ? 'Aucune matière ne vous est confiée dans cette classe.'
            : 'Aucune séquence n’est ouverte.'}
        </p>
      ) : (
        <ul className="mt-1 divide-y divide-[var(--color-ruling)]">
          {classroom.subjects.map((subject) => {
            const done = subject.entered_count >= subject.expected_count
            const action =
              !isOpen || done ? 'Voir' : subject.entered_count > 0 ? 'Continuer' : 'Saisir'
            return (
              <li key={subject.subject} className="flex items-center gap-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-medium">{subject.subject_name}</span>
                    <span className="text-sm tabular-nums text-[var(--color-text-muted)]">
                      {subject.entered_count} / {subject.expected_count}
                    </span>
                  </p>
                  <ProgressLine
                    value={
                      subject.expected_count > 0
                        ? (subject.entered_count / subject.expected_count) * 100
                        : 0
                    }
                    className="mt-1.5"
                  />
                </div>
                <Link
                  to={`/grades/entry?subject=${encodeURIComponent(subject.subject)}&sequence=${encodeURIComponent(sequenceId)}`}
                  aria-label={`${action} les notes de ${subject.subject_name}, ${classroom.classroom_name}`}
                  className="w-24 shrink-0 rounded-lg border border-[var(--color-border)] py-2 text-center text-sm font-medium text-[var(--color-action)] hover:bg-[var(--color-primary-light)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                >
                  {action}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function SubjectTrends({ classroom }: { classroom: TeacherDashboardClassroomDto }) {
  const subjects = classroom.subjects.filter((s) => s.evolution.length > 1)
  const labels = [
    ...new Map(
      subjects.flatMap((s) => s.evolution.map((p) => [p.sequence_number, p.label] as const)),
    ),
  ].sort((a, b) => a[0] - b[0])

  return (
    <ChartFigure
      title="Tendances par matière"
      columns={['Matière', ...labels.map(([, label]) => label)]}
      rows={subjects.map((s) => [
        s.subject_name,
        ...labels.map(([number]) =>
          formatGradeNumber(s.evolution.find((p) => p.sequence_number === number)?.average),
        ),
      ])}
      emptyMessage="Les tendances apparaîtront après deux séquences entièrement saisies."
      note="Moyenne de la classe sur 20, séquences entièrement saisies. Même échelle pour toutes les matières."
    >
      <TrendSketch subjects={subjects} />
    </ChartFigure>
  )
}
