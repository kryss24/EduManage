import { formatMoney } from '../../utils/formatters'
import { dayAndMonth } from '../../utils/week'
import { RowAction } from '../settings/RowAction'
import {
  describeCounts,
  feeRows,
  keptClasses,
  plural,
  postsSummary,
  STEPS,
  subjectsCount,
  type StepProps,
} from './answers'
import { Question } from './Question'

interface Props extends StepProps {
  onEdit: (step: string) => void
  onReview: () => void
}

const fullDate = (iso: string) => `${dayAndMonth(iso)} ${iso.slice(0, 4)}`

/** Ce qui sera créé, une ligne par sujet, avec l'étape où le changer. */
function summaryRows({ plan, answers }: Pick<StepProps, 'plan' | 'answers'>) {
  const classes = keptClasses(answers).length
  const posts = postsSummary(plan, answers)
  const fees = feeRows(plan, answers).length
  const raise =
    answers.raise_unit === 'PERCENT' ? `${answers.raise_value} %` : formatMoney(answers.raise_value)
  const lessons = answers.keep_subjects && answers.keep_timetable ? posts.lessons : 0
  const debts = formatMoney(plan.debts.amount)

  return [
    [
      'Année',
      '1',
      `Du ${fullDate(answers.start_date)} au ${fullDate(answers.end_date)}, ${
        answers.keep_sequences ? '6 séquences' : 'séquences à créer'
      }`,
    ],
    [
      'Classes',
      '2',
      classes === 0
        ? 'À créer'
        : `${plural(classes, 'classe')}, ${
            answers.keep_subjects
              ? plural(subjectsCount(plan, answers), 'matière')
              : 'matières à créer'
          }`,
    ],
    [
      'Enseignants',
      '3',
      posts.filled === 0
        ? 'À affecter'
        : `${plural(posts.filled, 'affectation')}${
            posts.vacant ? `, ${posts.vacant} à pourvoir` : ''
          }`,
    ],
    [
      'Emploi du temps',
      '3',
      lessons === 0
        ? 'À faire'
        : `${plural(lessons, 'cours', 'cours')}${
            posts.waiting ? `, dont ${posts.waiting} sans enseignant` : ''
          }`,
    ],
    [
      'Pension',
      '4',
      answers.fees === 'LATER' || fees === 0
        ? 'À fixer'
        : `${answers.fees === 'RAISE' ? `Hausse de ${raise}` : 'Même montant'}, ${plural(fees, 'classe')}`,
    ],
    [
      'Impayés',
      '4',
      plan.debts.amount === 0
        ? 'Aucun'
        : `${debts}, ${answers.keep_debts ? 'toujours payables' : 'plus réclamés'}`,
    ],
    [
      'Élèves',
      '5',
      answers.promotion === 'NOW' ? describeCounts(plan.pupils, false) : 'À faire passer plus tard',
    ],
  ] as const
}

export function LaunchStep({ plan, answers, change, onEdit, onReview }: Props) {
  const undecided = answers.promotion === 'NOW' ? plan.pupils.undecided : 0
  return (
    <>
      <Question
        title={`Quand activer l’année ${answers.label} ?`}
        options={[
          [false, 'Plus tard, je l’activerai moi-même'],
          [true, 'Dès maintenant'],
        ]}
        value={answers.activate}
        onChange={(activate) => change({ activate })}
        hint="Les parents voient la nouvelle classe à partir de l’activation."
      />

      <section>
        <h2 className="border-b border-[var(--color-border)] pb-3 text-base font-semibold">
          Résumé
        </h2>
        <dl className="divide-y divide-[var(--color-ruling)]">
          {summaryRows({ plan, answers }).map(([name, step, text]) => (
            <div key={name} className="flex flex-wrap items-center gap-x-4 py-2 text-sm">
              <dt className="w-40 shrink-0 text-[var(--color-text-muted)]">{name}</dt>
              <dd className="min-w-48 flex-1">{text}</dd>
              <dd>
                <RowAction aria-label={`Modifier : ${name}`} onClick={() => onEdit(step)}>
                  Modifier
                </RowAction>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {plan.blockers.length > 0 && (
        <section
          role="alert"
          className="rounded-lg border border-[var(--color-danger)] bg-[var(--color-danger-light)]/40 p-4 text-sm"
        >
          <h2 className="font-semibold">À corriger avant de créer l’année</h2>
          <ul className="mt-1">
            {plan.blockers.map(({ step, message }) => (
              <li key={message} className="flex flex-wrap items-center gap-x-4">
                <span className="flex-1">{message}</span>
                <RowAction onClick={() => onEdit(String(step))}>
                  Aller à l’étape « {STEPS[step - 1]!.name} »
                </RowAction>
              </li>
            ))}
          </ul>
        </section>
      )}

      {undecided > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 rounded-lg border border-[var(--color-ruling)] bg-[var(--color-primary-light)]/50 px-4 py-2 text-sm">
          <p className="min-w-60 flex-1">
            {undecided > 1
              ? `${undecided} élèves sont encore à décider. Ils ne seront pas réinscrits ; vous pourrez le faire plus tard.`
              : 'Un élève est encore à décider. Il ne sera pas réinscrit ; vous pourrez le faire plus tard.'}
          </p>
          <RowAction onClick={onReview}>
            {undecided > 1 ? 'Voir ces élèves' : 'Voir cet élève'}
          </RowAction>
        </div>
      )}
    </>
  )
}
