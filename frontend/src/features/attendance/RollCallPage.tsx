import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { closeRollCall } from '../../api/resources/attendance'
import type { MarkStatus, RollCallSheetDto } from '../../api/types/attendance'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Button, EmptyState, Input } from '../../components/ui'
import { longDay } from '../../utils/week'
import { clock, markText, plural, readMinutes, rollCallPath } from './format'
import { useAttendanceMutation, useRollCallSheetQuery } from './hooks'
import { MarkButtons, MinutesField, type MarkDraft } from './MarkFields'

/** Feuille d'appel : l'enseignant pour ses cours, la direction pour toute l'école. */
export function RollCallPage() {
  const [params] = useSearchParams()
  const { permissions } = useAuth()
  const target = {
    classroom: params.get('classroom') ?? '',
    date: params.get('date') ?? '',
    start_time: params.get('start') ?? '',
  }
  const query = useRollCallSheetQuery(target)
  const sheet = query.data
  const isDirection = hasFeatureAccess(permissions, 'attendance', 'A')
  const back = isDirection ? `/attendance?tab=roll-calls&date=${target.date}` : '/my-lessons'
  return (
    <div className="max-w-xl">
      <Link to={back} className="text-action text-sm text-[var(--color-primary)]">
        ← {isDirection ? 'Absences' : 'Mes cours'}
      </Link>
      <h1 className="mb-4 text-[2rem]">Appel</h1>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !Object.values(target).every(Boolean) ? (
        <EmptyState title="Aucun cours choisi" description="Revenez à la liste pour en choisir un." />
      ) : !sheet ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement de la classe...
        </p>
      ) : (
        <>
          <p className="font-bold">
            {sheet.slot.label}, {sheet.slot.classroom.name}
          </p>
          <p className="text-sm text-[var(--color-text-muted)] first-letter:uppercase">
            {longDay(sheet.slot.date)}, {sheet.slot.start_time} - {sheet.slot.end_time}
          </p>
          {sheet.slot.id ? (
            <DoneSheet sheet={sheet} isDirection={isDirection} />
          ) : !sheet.slot.started ? (
            <p className="mt-5 text-sm">
              Ce cours n’a pas encore commencé. L’appel s’ouvre à {sheet.slot.start_time}.
            </p>
          ) : (
            <OpenSheet key={rollCallPath(target)} sheet={sheet} back={back} />
          )}
        </>
      )}
    </div>
  )
}

function DoneSheet({ sheet, isDirection }: { sheet: RollCallSheetDto; isDirection: boolean }) {
  const noted = sheet.pupils.filter((pupil) => pupil.status !== 'PRESENT')
  return (
    <section className="mt-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h2 className="font-semibold">
        Terminé à {clock(sheet.slot.done_at!)} par {sheet.slot.done_by}
      </h2>
      {noted.length === 0 ? (
        <p className="mt-2 text-sm">Tous les élèves étaient présents.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--color-ruling)] text-sm">
          {noted.map((pupil) => (
            <li key={pupil.id} className="flex justify-between gap-3 py-2">
              <span>
                {pupil.last_name} {pupil.first_name}
              </span>
              <span className="font-medium">{markText(pupil.status, pupil.late_minutes)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">
        {isDirection
          ? 'Pour le corriger, choisissez cet appel dans « Appels du jour ».'
          : 'Une erreur ? Demandez à la direction de la corriger.'}
      </p>
    </section>
  )
}

const simple = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

function OpenSheet({ sheet, back }: { sheet: RollCallSheetDto; back: string }) {
  const navigate = useNavigate()
  const close = useAttendanceMutation(closeRollCall)
  const [marks, setMarks] = useState<Record<string, MarkDraft>>({})
  const [search, setSearch] = useState('')
  const lateAfter = sheet.late_after_minutes
  const noted = Object.entries(marks).filter(([, mark]) => mark.status !== 'PRESENT')
  const late = noted.filter(
    ([, mark]) => mark.status === 'LATE' && Number(mark.minutes) >= lateAfter,
  ).length
  const absent = noted.filter(([, mark]) => mark.status === 'ABSENT').length
  const isReady = noted.every(([, m]) => m.status !== 'LATE' || readMinutes(m.minutes) !== null)

  const choose = (id: string, status: MarkStatus) =>
    setMarks((current) => {
      const next = current[id]?.status === status ? 'PRESENT' : status
      return { ...current, [id]: { status: next, minutes: String(lateAfter) } }
    })
  const finish = () =>
    close.mutate(
      {
        classroom: sheet.slot.classroom.id,
        date: sheet.slot.date,
        start_time: sheet.slot.start_time,
        marks: noted.map(([student, { status, minutes }]) => ({
          student,
          status,
          late_minutes: status === 'LATE' ? readMinutes(minutes)! : 0,
        })),
      },
      { onSuccess: () => navigate(back) },
    )

  if (sheet.pupils.length === 0) return <EmptyState title="Cette classe n’a aucun élève" />
  return (
    <>
      <p className="mt-3 text-sm">Touchez seulement les élèves absents ou en retard.</p>
      <div className="mt-3">
        <Input
          type="search"
          aria-label="Chercher un élève"
          placeholder="Chercher un élève"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <ol className="mt-3 border-y border-[var(--color-ruling)] bg-[var(--color-surface)]">
        {sheet.pupils.map((pupil, index) => {
          const name = `${pupil.last_name} ${pupil.first_name}`
          const mark = marks[pupil.id]
          if (!simple(name).includes(simple(search))) return null
          return (
            <li
              key={pupil.id}
              className="grid grid-cols-[2.5rem_1fr] border-b border-[var(--color-ruling)] last:border-b-0"
            >
              <span className="self-center pr-2 text-right text-sm tabular-nums text-[var(--color-text-muted)]">
                {index + 1}
              </span>
              <div className="ruled-margin min-w-0 pr-2 pl-3">
                <div className="flex min-h-16 items-center justify-between gap-2">
                  <span className="min-w-0 font-medium wrap-anywhere">{name}</span>
                  <MarkButtons
                    pupil={name}
                    choices={['ABSENT', 'LATE']}
                    status={mark?.status ?? 'PRESENT'}
                    onChoose={(status) => choose(pupil.id, status)}
                  />
                </div>
                {mark?.status === 'LATE' && (
                  <MinutesField
                    pupil={name}
                    value={mark.minutes}
                    lateAfter={lateAfter}
                    onChange={(minutes) =>
                      setMarks((current) => ({ ...current, [pupil.id]: { ...mark, minutes } }))
                    }
                  />
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <div className="sticky -bottom-3 z-10 mt-4 space-y-2 rounded-t-xl border border-b-0 border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-lg sm:-bottom-6 sm:pb-6">
        {close.isError && <Alert variant="danger">{getHumanErrorMessage(close.error)}</Alert>}
        <p aria-live="polite" className="text-center text-sm font-medium">
          {isReady
            ? [
                plural(sheet.pupils.length - absent - late, 'présent'),
                plural(absent, 'absent'),
                plural(late, 'retard'),
              ].join(', ')
            : 'Indiquez les minutes de retard.'}
        </p>
        <Button
          className="h-12 w-full text-base"
          disabled={!isReady}
          isLoading={close.isPending}
          onClick={finish}
        >
          Terminer l’appel
        </Button>
      </div>
    </>
  )
}
