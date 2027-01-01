import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { decideHours } from '../../api/resources/payroll'
import type { HourDto, TeacherHoursDto, TeacherMonthDto } from '../../api/types/payroll'
import { useAuth } from '../../auth'
import { Alert, Button, Segments } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { hoursShort, hoursWith } from '../../utils/hours'
import { monthName } from '../../utils/months'
import { currentMonth } from './format'
import { HourPanel } from './HourPanel'
import { HoursTable } from './HoursTable'
import { usePayrollMutation, useTeacherHoursQuery } from './hooks'
import { PayrollError } from './PayrollError'

/** Les cours d'un vacataire, à valider un par un ou ensemble. */
export function TeacherHoursPage() {
  const teacher = useParams().id!
  const month = useSearchParams()[0].get('month') || currentMonth()
  const { data, error } = useTeacherHoursQuery(teacher, month)
  return (
    <div className="space-y-5">
      <Link
        to={`/finance?tab=hours&month=${month}`}
        className="text-action text-sm text-[var(--color-primary)]"
      >
        ← Retour aux heures
      </Link>
      {error ? (
        <PayrollError error={error} />
      ) : !data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des heures...
        </p>
      ) : (
        <Register key={`${teacher} ${month}`} data={data} />
      )}
    </div>
  )
}

type View = 'pending' | 'validated' | 'others'

const viewOf = ({ status }: HourDto): View =>
  status === 'PENDING' ? 'pending' : status === 'VALIDATED' ? 'validated' : 'others'

const NOTHING: Record<View, string> = {
  pending: 'Aucun cours à valider.',
  validated: 'Aucun cours validé.',
  others: 'Aucun cours rejeté ou non compté.',
}

function Register({ data: { month, summary, hours } }: { data: TeacherMonthDto }) {
  const canDecide = useAuth().user?.role === 'SCHOOL_ADMIN'
  const decide = usePayrollMutation(decideHours)
  const [view, setView] = useState<View>('pending')
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set())
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const inView = (wanted: View) => hours.filter((hour) => viewOf(hour) === wanted)
  const rows = inView(view)
  const chosen = rows.find(({ id }) => id === selected)
  const ticked = view === 'pending' ? rows.filter(({ id }) => !unticked.has(id)) : []
  const canTick = canDecide && view === 'pending'
  const finish = (text: string) => {
    setSelected(null)
    setMessage(text)
  }
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">Heures de {summary.name}</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          {monthName(month, true)}
          {summary.hourly_rate !== null && `, ${formatMoney(summary.hourly_rate)} par heure`}
        </p>
      </div>
      <p>{totals(summary)}</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segments
          label="Cours montrés"
          options={[
            ['pending', `À valider (${inView('pending').length})`],
            ['validated', `Validées (${inView('validated').length})`],
            ['others', `Rejetées et non comptées (${inView('others').length})`],
          ]}
          value={view}
          onChange={(next) => {
            setView(next)
            finish('')
          }}
        />
        {canTick && rows.length > 0 && (
          <Button
            disabled={ticked.length === 0}
            isLoading={decide.isPending}
            onClick={() =>
              decide.mutate(
                { hours: ticked.map(({ id }) => id), status: 'VALIDATED' },
                {
                  onSuccess: () =>
                    finish(ticked.length > 1 ? `${ticked.length} cours validés.` : 'Cours validé.'),
                },
              )
            }
          >
            {ticked.length > 1 ? `Valider les ${ticked.length} cours` : 'Valider le cours choisi'}
          </Button>
        )}
      </div>
      {decide.isError && <Alert variant="danger">{getHumanErrorMessage(decide.error)}</Alert>}
      <p aria-live="polite" className="text-sm font-medium text-[var(--color-success)]">
        {message}
      </p>
      {rows.length === 0 ? (
        <p className="border-y border-[var(--color-ruling)] py-8 text-center text-sm text-[var(--color-text-muted)]">
          {NOTHING[view]}
        </p>
      ) : (
        <div className={chosen ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]' : ''}>
          <HoursTable
            rows={rows}
            selected={chosen?.id}
            onSelect={(id) => {
              setMessage('')
              setSelected(id)
            }}
            ticked={canTick ? new Set(ticked.map(({ id }) => id)) : undefined}
            onTick={(ids, isTicked) =>
              setUnticked((current) => {
                const next = new Set(current)
                ids.forEach((id) => (isTicked ? next.delete(id) : next.add(id)))
                return next
              })
            }
          />
          {chosen && (
            <HourPanel key={chosen.id} hour={chosen} canDecide={canDecide} onDone={finish} />
          )}
        </div>
      )}
      <p className="text-sm text-[var(--color-text-muted)]">
        Une heure payée ne change plus. Une erreur se corrige sur le mois suivant.
      </p>
    </>
  )
}

/** « 30 h validées, 6 h à valider, 2 h rejetées, 2 h non comptées. » */
const totals = (summary: TeacherHoursDto) =>
  `${[
    hoursWith(summary.validated_minutes, 'validée'),
    `${hoursShort(summary.pending_minutes)} à valider`,
    hoursWith(summary.rejected_minutes, 'rejetée'),
    hoursWith(summary.uncounted_minutes, 'non comptée'),
  ].join(', ')}.`
