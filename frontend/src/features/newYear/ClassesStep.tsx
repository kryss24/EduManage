import type { PlanClass } from '../../api/types/yearPlans'
import { createIdempotencyKey } from '../../utils/idempotencyKey'
import { RowAction } from '../settings/RowAction'
import { plural, subjectsCount, type StepProps } from './answers'
import { Question } from './Question'
import { FIELD, HEAD, ROWS, TABLE_BOX } from './styles'

export function ClassesStep({ plan, answers, change }: StepProps) {
  const setClass = (key: string, part: Partial<PlanClass>) =>
    change({ classes: answers.classes.map((c) => (c.key === key ? { ...c, ...part } : c)) })

  const addClass = () =>
    change({
      classes: [
        ...answers.classes,
        {
          key: createIdempotencyKey(),
          source: null,
          name: '',
          level: plan.levels[0]!.id,
          capacity: null,
          kept: true,
        },
      ],
    })

  const subjects = subjectsCount(plan, answers)
  return (
    <>
      <Question
        title="Voulez-vous reproduire la liste des classes ?"
        options={[
          [true, `Oui, celles de ${plan.source_label}`],
          [false, 'Non, je les créerai moi-même'],
        ]}
        value={answers.keep_classes}
        onChange={(keep_classes) => change({ keep_classes })}
        hint={
          answers.keep_classes
            ? undefined
            : 'Sans classe, ni les matières, ni les enseignants, ni la pension ne sont repris.'
        }
      >
        {answers.keep_classes && (
          <>
            <div className={TABLE_BOX}>
              <table className="w-full min-w-xl text-sm">
                <thead className={HEAD}>
                  <tr>
                    <th scope="col" className="w-14">
                      <span className="sr-only">Garder</span>
                    </th>
                    <th scope="col">Classe</th>
                    <th scope="col">Niveau</th>
                    <th scope="col">Places</th>
                  </tr>
                </thead>
                <tbody className={ROWS}>
                  {answers.classes.map((item) => (
                    <ClassRow
                      key={item.key}
                      item={item}
                      levels={plan.levels}
                      onChange={(part) => setClass(item.key, part)}
                      onRemove={() =>
                        change({ classes: answers.classes.filter((c) => c.key !== item.key) })
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <RowAction onClick={addClass}>Ajouter une classe</RowAction>
          </>
        )}
      </Question>

      {answers.keep_classes && (
        <Question
          title="Garder les matières et leurs coefficients ?"
          options={[
            [true, 'Oui, comme cette année'],
            [false, 'Non, je les créerai plus tard'],
          ]}
          value={answers.keep_subjects}
          onChange={(keep_subjects) => change({ keep_subjects })}
          hint={`${plural(subjects, 'matière')} dans les classes choisies.`}
        />
      )}
    </>
  )
}

interface RowProps {
  item: PlanClass
  levels: { id: string; name: string }[]
  onChange: (part: Partial<PlanClass>) => void
  onRemove: () => void
}

function ClassRow({ item, levels, onChange, onRemove }: RowProps) {
  const name = item.name || 'nouvelle classe'
  const level = levels.find(({ id }) => id === item.level)?.name
  return (
    <tr className={item.kept ? '' : 'bg-[var(--color-bg)] text-[var(--color-text-muted)]'}>
      <td>
        {item.source ? (
          <input
            type="checkbox"
            aria-label={`Garder ${name}`}
            checked={item.kept}
            onChange={(event) => onChange({ kept: event.target.checked })}
            className="block h-5 w-5 accent-[var(--color-primary)]"
          />
        ) : (
          <RowAction danger aria-label={`Retirer ${name}`} onClick={onRemove}>
            Retirer
          </RowAction>
        )}
      </td>
      <td>
        <input
          aria-label={`Nom de ${name}`}
          value={item.name}
          maxLength={50}
          disabled={!item.kept}
          onChange={(event) => onChange({ name: event.target.value })}
          className={`${FIELD} max-w-60`}
        />
      </td>
      <td>
        {item.source ? (
          `Niveau : ${level}`
        ) : (
          <select
            aria-label={`Niveau de ${name}`}
            value={item.level}
            onChange={(event) => onChange({ level: event.target.value })}
            className={`${FIELD} max-w-40`}
          >
            {levels.map(({ id, name: text }) => (
              <option key={id} value={id}>
                {text}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>
        <input
          type="number"
          min={1}
          aria-label={`Places en ${name}`}
          value={item.capacity ?? ''}
          disabled={!item.kept}
          onChange={(event) => onChange({ capacity: Number(event.target.value) || null })}
          className={`${FIELD} max-w-28`}
        />
      </td>
    </tr>
  )
}
