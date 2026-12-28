import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { AdminDashboardDto } from '../../api/types/dashboards'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Button, SummaryStrip } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useSchoolNoticesQuery } from '../notices/hooks'
import {
  AverageHistogram,
  AverageLine,
  CashFlowChart,
  ClassroomAverages,
  GradeRegister,
  Headcounts,
  TuitionDonut,
} from './adminCharts'
import { formatLogDate } from './formatLogDate'
import { useAdminDashboardQuery } from './hooks'

const SECTION_TITLE = 'font-cursive text-lg leading-loose text-[var(--color-brand-navy)]'

function plural(count: number, one: string, many: string) {
  return `${count} ${count > 1 ? many : one}`
}

/** Page du jour du cahier de bord de la direction. */
export function AdminDashboard() {
  const [yearId, setYearId] = useState('')
  const query = useAdminDashboardQuery(yearId || undefined)
  const data = query.data

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">Tableau de bord</h1>
          <p className="text-sm text-[var(--color-text-muted)]">L’école en un coup d’œil</p>
        </div>
        {data?.academic_year && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Année scolaire"
              value={yearId || (data.academic_year ?? '')}
              onChange={(e) => setYearId(e.target.value)}
              className="h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            >
              {data.available_years.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.label}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              className="h-10"
              isLoading={query.isFetching}
              onClick={() => void query.refetch()}
            >
              Actualiser
            </Button>
          </div>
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
          Chargement du tableau de bord...
        </p>
      ) : (
        <>
          {!data.academic_year && (
            <Alert variant="info">
              Commencez par créer l’année scolaire dans les{' '}
              <Link to="/settings?tab=general" className="font-semibold underline">
                Paramètres
              </Link>
              . Les classes et les élèves viennent ensuite.
            </Alert>
          )}
          <AdminSheet data={data} />
        </>
      )}
    </div>
  )
}

interface Task {
  id: string
  label: string
  link: { to: string; label: string } | null
}

/** Ce qui attend une décision de la direction, déduit des chiffres de la page. */
function buildTasks(
  data: AdminDashboardDto,
  canReadReports: boolean,
  pendingNotices: number,
): Task[] {
  const tasks: Task[] = data.grade_progress.flatMap((row) =>
    row.sequences.flatMap((s) => {
      if (s.status !== 'SUBMITTED' && s.status !== 'VALIDATED') return []
      const action = s.status === 'SUBMITTED' ? 'valider' : 'publier'
      return [
        {
          id: `${row.classroom}-${s.sequence}`,
          label: `Notes de ${row.classroom_name} à ${action}, séquence ${s.sequence_number}`,
          link: {
            to: `/grades?tab=validation&classroom=${row.classroom}&sequence=${s.sequence}`,
            label: 'Ouvrir',
          },
        },
      ]
    }),
  )
  if (pendingNotices > 0) {
    tasks.push({
      id: 'notices',
      label: `${plural(pendingNotices, 'mot', 'mots')} aux parents à valider`,
      link: { to: '/notices', label: 'Relire' },
    })
  }
  const overdue = data.tuition.overdue_students_count
  if (overdue > 0) {
    tasks.push({
      id: 'overdue',
      label: `${plural(overdue, 'élève', 'élèves')} en retard de pension`,
      link: canReadReports ? { to: '/finance?tab=reports', label: 'Voir les impayés' } : null,
    })
  }
  return tasks
}

function AdminSheet({ data }: { data: AdminDashboardDto }) {
  const { permissions } = useAuth()
  const pendingNotices = useSchoolNoticesQuery(undefined, { status: 'PENDING' }).data?.count ?? 0
  const tasks = buildTasks(
    data,
    hasFeatureAccess(permissions, 'financial_reports', 'L'),
    pendingNotices,
  )

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
      <SummaryStrip
        compact
        items={[
          {
            label: 'Élèves',
            value: data.students_count,
            note: `${plural(data.girls_count, 'fille', 'filles')}, ${plural(data.boys_count, 'garçon', 'garçons')}`,
          },
          { label: 'Enseignants', value: data.teachers_count },
          { label: 'Classes', value: data.classrooms_count },
          {
            label: 'Moyenne de l’école',
            value:
              data.school_average === null ? '—' : `${formatGradeNumber(data.school_average)} / 20`,
          },
          {
            label: 'Pension recouvrée',
            value:
              data.tuition.total_expected === 0
                ? '—'
                : `${formatGradeNumber(data.tuition.recovery_rate)} %`,
            note:
              data.tuition.total_expected === 0
                ? 'Aucune pension configurée'
                : `Reste ${formatMoney(data.tuition.total_remaining)}`,
          },
        ]}
      />
      <div className="grid gap-px border-t border-[var(--color-ruling)] bg-[var(--color-ruling)] lg:grid-cols-6 [&>*]:min-w-0 [&>*]:bg-[var(--color-surface)] [&>*]:p-4 sm:[&>*]:p-6">
        <section className="lg:col-span-6">
          <h2 className={SECTION_TITLE}>À traiter</h2>
          {tasks.length === 0 ? (
            <p className="py-2 text-sm text-[var(--color-text-muted)]">
              Rien n’attend votre décision.
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-[var(--color-ruling)]">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm"
                >
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 -rotate-3 rounded-[3px] border-2 border-[var(--color-accent)]"
                    />
                    {task.label}
                  </span>
                  {task.link && (
                    <Link
                      to={task.link.to}
                      aria-label={`${task.link.label} : ${task.label}`}
                      className="text-action text-sm text-[var(--color-action)]"
                    >
                      {task.link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="lg:col-span-4">
          <CashFlowChart data={data} />
        </div>
        <div className="lg:col-span-2">
          <TuitionDonut data={data} />
        </div>
        <div className="lg:col-span-3">
          <AverageLine data={data} />
        </div>
        <div className="lg:col-span-3">
          <AverageHistogram data={data} />
        </div>
        <div className="lg:col-span-3 xl:col-span-2">
          <ClassroomAverages data={data} />
        </div>
        <div className="lg:col-span-3 xl:col-span-2">
          <GradeRegister data={data} />
        </div>
        <div className="lg:col-span-6 xl:col-span-2">
          <Headcounts data={data} />
        </div>
        <section className="lg:col-span-6">
          <h2 className={SECTION_TITLE}>Activités récentes</h2>
          {data.recent_activities.length === 0 ? (
            <p className="py-3 text-sm text-[var(--color-text-muted)]">
              Rien n’a encore été enregistré pour cette année.
            </p>
          ) : (
            <ul className="mt-1 gap-x-12 lg:grid lg:grid-cols-2">
              {data.recent_activities.map((activity) => (
                <li key={activity.id} className="flex gap-4 border-b border-[var(--color-ruling)] py-2.5 text-sm">
                  <time
                    dateTime={activity.created_at}
                    className="w-20 shrink-0 text-xs leading-5 text-[var(--color-text-muted)]"
                  >
                    {formatLogDate(activity.created_at)}
                  </time>
                  <p className="min-w-0">
                    {activity.label}{' '}
                    <span className="block text-xs text-[var(--color-text-muted)]">
                      {activity.actor_name}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
