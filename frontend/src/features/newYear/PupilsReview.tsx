import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { Outcome, PlanPupilDto, PlanPupilsDto } from '../../api/types/yearPlans'
import { Alert, Segments } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { describeCounts, plural } from './answers'
import { usePlanMutations, usePlanPupilsQuery } from './hooks'
import { PupilPanel } from './PupilPanel'
import { FIELD, HEAD, ROWS, TABLE_BOX, STACKED } from './styles'

const OUTCOMES: [Outcome, string][] = [
  ['ADMITTED', 'Admis'],
  ['REPEATS', 'Redouble'],
  ['LEAVES', 'Quitte l’école'],
  ['UNDECIDED', 'À décider'],
]

/** Choix en cours : pas encore gardé, car il manque la classe ou le motif. */
export type Choice = Pick<PlanPupilDto, 'outcome' | 'target'>

interface Props {
  planId: string
  /** Niveaux de l'école, du plus bas au plus haut */
  levels: { id: string }[]
  /** Ouvre d'abord la liste des élèves à décider */
  onlyUndecided: boolean
}

export function PupilsReview({ planId, levels, onlyUndecided }: Props) {
  const [classroom, setClassroom] = useState<string>()
  const [view, setView] = useState<'all' | 'undecided'>(onlyUndecided ? 'undecided' : 'all')
  const { data, error } = usePlanPupilsQuery(planId, classroom)

  if (error) return <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
  if (!data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des élèves...
      </p>
    )
  }
  const waiting = data.students.filter((row) => row.outcome === 'UNDECIDED').length
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          Classe :
          <select
            value={data.classroom ?? ''}
            onChange={(event) => setClassroom(event.target.value)}
            className={`${FIELD} !w-auto min-w-48`}
          >
            {data.classrooms.map(({ id, name, counts }) => (
              <option key={id} value={id}>
                {name}
                {counts.undecided > 0 ? ` (${counts.undecided} à décider)` : ''}
              </option>
            ))}
          </select>
        </label>
        <Segments
          label="Élèves affichés"
          options={[
            ['all', `Tous (${data.students.length})`],
            ['undecided', `À décider (${waiting})`],
          ]}
          value={view}
          onChange={setView}
        />
        <p className="text-sm text-[var(--color-text-muted)] sm:ml-auto">
          {describeCounts(data.counts)}
        </p>
      </div>
      <Decisions
        key={data.classroom}
        planId={planId}
        levels={levels}
        data={data}
        onlyUndecided={view === 'undecided'}
      />
    </div>
  )
}

function Decisions({
  planId,
  levels,
  data,
  onlyUndecided,
}: {
  planId: string
  levels: Props['levels']
  data: PlanPupilsDto
  onlyUndecided: boolean
}) {
  const { decide, reset } = usePlanMutations(planId)
  const [draft, setDraft] = useState<(Choice & { student: string }) | null>(null)
  const from = data.classrooms.find(({ id }) => id === data.classroom)

  const save = (row: PlanPupilDto, choice: Choice, reason: string) =>
    decide.mutate({ student: row.student, ...choice, reason }, { onSuccess: () => setDraft(null) })

  const needsReason = (row: PlanPupilDto, { outcome }: Choice) =>
    outcome === 'ADMITTED' && row.average !== null && row.average < data.pass_average

  const choose = (row: PlanPupilDto, choice: Choice) => {
    decide.reset()
    const needsClass = choice.outcome === 'ADMITTED' || choice.outcome === 'REPEATS'
    if ((needsClass && !choice.target) || needsReason(row, choice)) {
      setDraft({ student: row.student, ...choice })
    } else {
      setDraft(null)
      save(row, choice, '')
    }
  }

  /** La classe ne change pas de sens tout seul : vide quand il y a plusieurs possibilités. */
  const suggested = (outcome: Outcome): string => {
    if (!from || outcome === 'LEAVES' || outcome === 'UNDECIDED') return ''
    const repeated = data.targets.filter((t) => t.level === from.level)
    const next = levels[levels.findIndex(({ id }) => id === from.level) + 1]?.id
    const choices = outcome === 'REPEATS' ? repeated : data.targets.filter((t) => t.level === next)
    const sameName = choices.find((t) => t.name === from.name)
    return (sameName ?? (choices.length === 1 ? choices[0] : undefined))?.key ?? ''
  }

  const shown = data.students.filter(
    (row) => !onlyUndecided || row.outcome === 'UNDECIDED' || row.student === draft?.student,
  )
  const selected = data.students.find((row) => row.student === draft?.student)

  return (
    <div className={`grid items-start gap-5 ${selected ? 'xl:grid-cols-[1fr_20rem]' : ''}`}>
      <div className="min-w-0">
        {shown.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            {data.students.length === 0
              ? 'Aucun élève dans cette classe.'
              : 'Tous les élèves de cette classe ont une décision.'}
          </p>
        ) : (
          <div className={TABLE_BOX}>
            <table className={`w-full text-sm sm:min-w-2xl ${STACKED}`}>
              <thead className={HEAD}>
                <tr>
                  <th scope="col">Élève</th>
                  <th scope="col">Moyenne annuelle</th>
                  <th scope="col">Décision</th>
                  <th scope="col">Classe en {data.label}</th>
                </tr>
              </thead>
              <tbody className={ROWS}>
                {shown.map((row) => (
                  <PupilRow
                    key={row.student}
                    row={row}
                    choice={draft?.student === row.student ? draft : row}
                    isOpen={draft?.student === row.student}
                    targets={data.targets}
                    level={from?.level}
                    onOutcome={(outcome) => choose(row, { outcome, target: suggested(outcome) })}
                    onTarget={(target) =>
                      choose(row, {
                        outcome: (draft?.student === row.student ? draft : row).outcome,
                        target,
                      })
                    }
                    onOpen={() =>
                      setDraft({ student: row.student, outcome: row.outcome, target: row.target })
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!draft && decide.error && (
          <Alert variant="danger" className="mt-3">
            {getHumanErrorMessage(decide.error)}
          </Alert>
        )}
      </div>

      {selected && draft && (
        <PupilPanel
          key={selected.student}
          pupil={selected}
          choice={draft}
          passAverage={data.pass_average}
          needsReason={needsReason(selected, draft)}
          error={decide.error ?? reset.error}
          isSaving={decide.isPending || reset.isPending}
          onKeep={(reason) => save(selected, draft, reason)}
          onReset={() => reset.mutate(selected.student, { onSuccess: () => setDraft(null) })}
          onClose={() => setDraft(null)}
        />
      )}
    </div>
  )
}

interface RowProps {
  row: PlanPupilDto
  choice: Choice
  isOpen: boolean
  targets: PlanPupilsDto['targets']
  /** Niveau de la classe de départ */
  level: string | undefined
  onOutcome: (outcome: Outcome) => void
  onTarget: (target: string) => void
  onOpen: () => void
}

function PupilRow({ row, choice, isOpen, targets, level, onOutcome, onTarget, onOpen }: RowProps) {
  const name = `${row.last_name} ${row.first_name}`
  const hasClass = choice.outcome === 'ADMITTED' || choice.outcome === 'REPEATS'
  const possible = targets.filter(
    (target) => (target.level === level) === (choice.outcome === 'REPEATS'),
  )
  return (
    <tr className={isOpen ? 'bg-[var(--color-primary-light)]/50' : ''}>
      <td>
        <button
          type="button"
          onClick={onOpen}
          className="cursor-pointer text-left font-semibold hover:underline"
        >
          {name}
        </button>
        {row.debt > 0 && (
          <p className="text-[var(--color-text-muted)]">Doit {formatMoney(row.debt)}</p>
        )}
      </td>
      <td className="tabular-nums">
        {row.average !== null ? (
          formatGradeNumber(row.average)
        ) : (
          <span className="text-[var(--color-text-muted)]">
            {plural(row.sequences_count, 'séquence')} sur 6
          </span>
        )}
      </td>
      {row.is_enrolled ? (
        <>
          <td>Réinscrit</td>
          <td>{targets.find((t) => t.key === row.target)?.name}</td>
        </>
      ) : (
        <>
          <td>
            <select
              aria-label={`Décision pour ${name}`}
              value={choice.outcome}
              onChange={(event) => onOutcome(event.target.value as Outcome)}
              className={`${FIELD} sm:min-w-40`}
            >
              {OUTCOMES.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </td>
          <td>
            <select
              aria-label={`Classe suivante de ${name}`}
              value={choice.target}
              disabled={!hasClass}
              onChange={(event) => onTarget(event.target.value)}
              className={`${FIELD} sm:min-w-40`}
            >
              <option value="">{hasClass ? 'À choisir' : ''}</option>
              {possible.map((target) => (
                <option key={target.key} value={target.key}>
                  {target.name}
                  {target.capacity ? ` (${target.pupils_count} sur ${target.capacity})` : ''}
                </option>
              ))}
            </select>
          </td>
        </>
      )}
    </tr>
  )
}
