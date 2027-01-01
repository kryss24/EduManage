import { useState } from 'react'
import type { PlanAnswers } from '../../api/types/yearPlans'
import { formatMoney } from '../../utils/formatters'
import { feeRows, installmentsNeeded, plural, type StepProps } from './answers'
import { Question } from './Question'
import { FIELD, HEAD, ROWS, TABLE_BOX } from './styles'

export function FeesStep({ plan, answers, change }: StepProps) {
  const rows = feeRows(plan, answers)
  const needed = installmentsNeeded(plan, answers)
  const { students_count, amount } = plan.debts

  const setAmount = (classroom: string, value: number) =>
    change({
      fee_amounts: [
        ...answers.fee_amounts.filter((row) => row.classroom !== classroom),
        ...(value > 0 ? [{ classroom, amount: value }] : []),
      ],
    })

  return (
    <>
      <Question
        title="Reprendre la pension de chaque classe ?"
        options={[
          ['SAME', 'Oui, au même montant'],
          ['RAISE', 'Oui, avec une hausse', <RaiseFields key="raise" {...{ answers, change }} />],
          ['LATER', 'Non, je la fixerai plus tard'],
        ]}
        value={answers.fees}
        onChange={(fees) => change({ fees })}
        hint={rows.length === 0 ? 'Aucune classe reprise n’a de pension cette année.' : undefined}
      >
        {answers.fees !== 'LATER' && rows.length > 0 && (
          <div className={TABLE_BOX}>
            <table className="w-full min-w-lg text-sm">
              <thead className={HEAD}>
                <tr>
                  <th scope="col">Classe</th>
                  <th scope="col">{plan.source_label}</th>
                  <th scope="col">{answers.label}</th>
                </tr>
              </thead>
              <tbody className={ROWS}>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <td className="font-semibold">{row.name}</td>
                    <td className="tabular-nums">{formatMoney(row.before)}</td>
                    <td>
                      {answers.fees === 'RAISE' ? (
                        <AmountInput
                          label={`Pension de ${row.name} en ${answers.label}`}
                          amount={row.after}
                          onChange={(amount) => setAmount(row.key, amount)}
                        />
                      ) : (
                        <span className="tabular-nums">{formatMoney(row.after)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Question>

      {answers.fees !== 'LATER' && needed > 0 && (
        <Question
          title="Décaler les dates des tranches d’un an ?"
          options={[
            [true, 'Oui'],
            [false, 'Non, je choisis les dates'],
          ]}
          value={answers.shift_due_dates}
          onChange={(shift_due_dates) => change({ shift_due_dates })}
        >
          {!answers.shift_due_dates && (
            <div className="flex flex-wrap gap-4">
              {Array.from({ length: needed }, (_, index) => (
                <label key={index} className="text-sm">
                  <span className="mb-1 block font-medium">Tranche {index + 1}</span>
                  <input
                    type="date"
                    value={answers.due_dates[index] ?? ''}
                    onChange={(event) =>
                      change({
                        due_dates: Array.from({ length: needed }, (_row, i) =>
                          i === index ? event.target.value : (answers.due_dates[i] ?? ''),
                        ),
                      })
                    }
                    className={`${FIELD} w-44`}
                  />
                </label>
              ))}
            </div>
          )}
        </Question>
      )}

      <Question
        title={`Que faire des impayés de ${plan.source_label} ?`}
        options={[
          [true, 'Les garder visibles et payables'],
          [false, 'Ne plus les réclamer'],
        ]}
        value={answers.keep_debts}
        onChange={(keep_debts) => change({ keep_debts })}
        hint={
          amount === 0
            ? 'Aucun élève ne doit d’argent.'
            : `${plural(students_count, 'élève')} ${
                students_count > 1 ? 'doivent' : 'doit'
              } encore ${formatMoney(amount)}.${
                answers.keep_debts
                  ? ''
                  : ' Les parents ne les verront plus une fois l’année terminée. Rien n’est effacé : vous pourrez y revenir.'
              }`
        }
      />
    </>
  )
}

function RaiseFields({
  answers,
  change,
}: {
  answers: PlanAnswers
  change: (part: Partial<PlanAnswers>) => void
}) {
  const isOff = answers.fees !== 'RAISE'
  // Une nouvelle hausse remplace les montants écrits à la main
  return (
    <span className="flex gap-2">
      <input
        type="number"
        min={0}
        aria-label="Hausse"
        disabled={isOff}
        value={answers.raise_value || ''}
        onChange={(event) =>
          change({
            raise_value: Math.max(0, Math.round(Number(event.target.value))),
            fee_amounts: [],
          })
        }
        className={`${FIELD} w-24`}
      />
      <select
        aria-label="Unité de la hausse"
        disabled={isOff}
        value={answers.raise_unit}
        onChange={(event) =>
          change({
            raise_unit: event.target.value as PlanAnswers['raise_unit'],
            fee_amounts: [],
          })
        }
        className={`${FIELD} w-24`}
      >
        <option value="PERCENT">%</option>
        <option value="AMOUNT">FCFA</option>
      </select>
    </span>
  )
}

/** Le texte tapé reste tel quel tant qu'on est dans le champ : on peut donc le vider. */
function AmountInput({
  label,
  amount,
  onChange,
}: {
  label: string
  amount: number
  onChange: (amount: number) => void
}) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <input
      inputMode="numeric"
      aria-label={label}
      value={typed ?? amount.toLocaleString('fr-FR')}
      onChange={(event) => {
        setTyped(event.target.value)
        onChange(Number(event.target.value.replace(/\D/g, '')))
      }}
      onBlur={() => setTyped(null)}
      className={`${FIELD} max-w-44 tabular-nums`}
    />
  )
}
