import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { HonorRollDto } from '../../api/types/honorRolls'
import { useAuth } from '../../auth'
import { Alert, Button, EmptyState } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { HonorRollPreview } from './HonorRollPreview'
import { HonorRollTable } from './HonorRollTable'
import { useHonorRollMutations, useHonorRollQuery } from './hooks'
import { RemovedPupils } from './RemovedPupils'

const SELECT = 'min-h-10 rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm'

export function HonorRollsPage() {
  const { effectiveSchoolId } = useAuth()
  if (effectiveSchoolId) return <HonorRolls key={effectiveSchoolId} />
  return (
    <Alert variant="info" title="Sélection d'école requise">
      Sélectionnez une école dans la barre supérieure pour voir ses tableaux d’honneur.
    </Alert>
  )
}

function HonorRolls() {
  const { activeYear } = useAcademicContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const classrooms =
    useClassroomsQuery({ academic_year: activeYear?.id, page_size: 100, ordering: 'level__order' })
      .data?.results ?? []
  const classroom = searchParams.get('classroom') ?? classrooms[0]?.id ?? ''
  const query = useHonorRollQuery(classroom, searchParams.get('period') ?? undefined)
  const { print } = useHonorRollMutations()
  // Tout est coché au départ : on ne retient que les élèves décochés
  const [unchecked, setUnchecked] = useState<ReadonlySet<string>>(new Set())
  const roll = query.data
  const selected = roll?.entries.filter((entry) => !unchecked.has(entry.student)) ?? []

  const show = (changes: Record<string, string>) => {
    setSearchParams(
      { ...(classroom && { classroom }), ...(roll && { period: roll.period }), ...changes },
      { replace: true },
    )
    setUnchecked(new Set())
    print.reset()
  }
  const handlePrint = (students?: string[]) => {
    if (roll) print.mutate({ classroom, period: roll.period, ...(students && { students }) })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-2xl font-bold">Tableaux d’honneur</h1>
          <div className="flex gap-2">
            <select
              aria-label="Période"
              value={roll?.period ?? ''}
              onChange={(event) => show({ period: event.target.value })}
              className={SELECT}
            >
              {roll?.periods.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Classe"
              value={classroom}
              onChange={(event) => show({ classroom: event.target.value })}
              className={SELECT}
            >
              {classrooms.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link
            to="/settings?tab=honor-rolls"
            className="text-action text-sm text-[var(--color-primary)]"
          >
            Régler les conditions
          </Link>
          <Button
            disabled={selected.length === 0}
            isLoading={print.isPending}
            onClick={() =>
              handlePrint(
                selected.length === roll?.entries.length
                  ? undefined
                  : selected.map((entry) => entry.student),
              )
            }
          >
            {selected.length > 1 ? `Imprimer les ${selected.length} tableaux` : 'Imprimer le tableau'}
          </Button>
        </div>
      </div>
      {print.isError && <Alert variant="danger">{getHumanErrorMessage(print.error)}</Alert>}
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : roll ? (
        <Roll
          key={`${roll.classroom}-${roll.period}`}
          roll={roll}
          unchecked={unchecked}
          isPrinting={print.isPending}
          onCheck={setUnchecked}
          onPrint={(student) => handlePrint([student])}
        />
      ) : (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement du tableau d’honneur...
        </p>
      )}
    </div>
  )
}

interface RollProps {
  roll: HonorRollDto
  unchecked: ReadonlySet<string>
  isPrinting: boolean
  onCheck: (unchecked: ReadonlySet<string>) => void
  onPrint: (student: string) => void
}

function Roll({ roll, unchecked, isPrinting, onCheck, onPrint }: RollProps) {
  const [previewed, setPreviewed] = useState<string | null>(null)
  const { apply, remove, restore } = useHonorRollMutations()
  const { classroom, period, entries, removed } = roll
  const target = { classroom, period }
  const entry = entries.find((item) => item.student === previewed) ?? entries[0]
  const isBusy = isPrinting || apply.isPending || remove.isPending || restore.isPending
  const error = apply.error ?? remove.error ?? restore.error
  const isReady = roll.status === 'READY'
  const current = formatGradeNumber(roll.current_min_average)

  const toggle = (student: string) => {
    const next = new Set(unchecked)
    if (!next.delete(student)) next.add(student)
    onCheck(next)
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-sm">
        <p>
          Moyenne minimale pour cette classe :{' '}
          <strong className="font-semibold">{formatGradeNumber(roll.min_average)} / 20</strong>
        </p>
        {isReady && <p className="text-[var(--color-text-muted)]">{countText(roll)}</p>}
      </div>
      {error && <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>}
      {isReady && roll.current_min_average !== roll.min_average && (
        <Notice
          text={`Les réglages demandent maintenant ${current} / 20. Cette liste garde sa moyenne minimale.`}
          action={`Appliquer ${current} / 20 à cette liste`}
          isLoading={apply.isPending}
          onAction={() => apply.mutate(target)}
        />
      )}
      {roll.status === 'NOT_CREATED' && (
        <Notice
          text="Toutes les notes de cette période sont publiées, mais la liste n’existe pas encore."
          action="Créer la liste"
          isLoading={apply.isPending}
          onAction={() => apply.mutate(target)}
        />
      )}
      {roll.status === 'WAITING' && <Waiting missing={roll.missing_sequences} />}
      {isReady && (
        <div className="grid items-start gap-6 xl:grid-cols-12">
          <div className="min-w-0 space-y-6 xl:col-span-7">
            {entries.length > 0 ? (
              <HonorRollTable
                entries={entries}
                isSelected={(student) => !unchecked.has(student)}
                previewed={entry?.student}
                isBusy={isBusy}
                onToggle={toggle}
                onToggleAll={() =>
                  onCheck(new Set(unchecked.size ? [] : entries.map((item) => item.student)))
                }
                onPreview={setPreviewed}
                onPrint={onPrint}
                onRemove={(student, reason, onDone) =>
                  remove.mutate({ ...target, student, reason }, { onSuccess: onDone })
                }
              />
            ) : (
              <EmptyState title="Aucun élève au tableau d’honneur" />
            )}
            {removed.length > 0 && (
              <RemovedPupils
                pupils={removed}
                isBusy={isBusy}
                onRestore={(student) => restore.mutate({ ...target, student })}
              />
            )}
          </div>
          {entry && (
            <div className="min-w-0 xl:col-span-5">
              <HonorRollPreview roll={roll} entry={entry} />
            </div>
          )}
        </div>
      )}
    </>
  )
}

function countText({ entries, removed, class_size }: HonorRollDto): string {
  const listed = `${entries.length} ${entries.length > 1 ? 'élèves inscrits' : 'élève inscrit'}`
  const count = removed.length
  return `${listed} sur ${class_size}${count ? `, ${count} ${count > 1 ? 'retirés' : 'retiré'}` : ''}`
}

function Notice(props: { text: string; action: string; isLoading: boolean; onAction: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--color-warning-light)] px-4 py-3 text-sm">
      <p>{props.text}</p>
      <Button size="sm" variant="secondary" isLoading={props.isLoading} onClick={props.onAction}>
        {props.action}
      </Button>
    </div>
  )
}

function Waiting({ missing }: { missing: number[] }) {
  return (
    <EmptyState
      title="Liste pas encore prête"
      description={`Il reste à publier les notes ${
        missing.length > 1 ? `des séquences ${missing.join(', ')}` : `de la séquence ${missing[0]}`
      } de cette classe.`}
      action={
        <Link
          to="/grades?tab=validation"
          className="text-action text-sm text-[var(--color-primary)]"
        >
          Voir la validation des notes
        </Link>
      }
    />
  )
}
