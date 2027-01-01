import type { PlanPeriod } from '../../api/types/yearPlans'
import { Input } from '../../components/ui'
import type { StepProps } from './answers'
import { Question } from './Question'
import { FIELD, HEAD, ROWS, TABLE_BOX } from './styles'

const BLANK: PlanPeriod[] = Array.from({ length: 6 }, () => ({ start_date: '', end_date: '' }))

export function YearStep({ plan, answers, change }: StepProps) {
  const sequences = answers.sequences.length === 6 ? answers.sequences : BLANK
  const setSequence = (index: number, part: Partial<PlanPeriod>) =>
    change({ sequences: sequences.map((row, i) => (i === index ? { ...row, ...part } : row)) })

  return (
    <>
      <section>
        <h2 className="text-base font-semibold">Quelles sont les dates de l’année ?</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Input
            label="Nom de l’année"
            value={answers.label}
            maxLength={20}
            onChange={(event) => change({ label: event.target.value })}
          />
          <Input
            label="Début"
            type="date"
            value={answers.start_date}
            onChange={(event) => change({ start_date: event.target.value })}
          />
          <Input
            label="Fin"
            type="date"
            value={answers.end_date}
            onChange={(event) => change({ end_date: event.target.value })}
          />
        </div>
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          Ce sont les dates de {plan.source_label}, décalées d’un an.
        </p>
      </section>

      <Question
        title="Voulez-vous reprendre le découpage des 6 séquences ?"
        options={[
          [true, 'Oui, avec les dates décalées d’un an'],
          [false, 'Non, je les créerai plus tard'],
        ]}
        value={answers.keep_sequences}
        onChange={(keep_sequences) => change({ keep_sequences })}
      >
        {answers.keep_sequences && (
          <div className={TABLE_BOX}>
            <table className="w-full min-w-lg text-sm">
              <thead className={HEAD}>
                <tr>
                  <th scope="col">Séquence</th>
                  <th scope="col">Trimestre</th>
                  <th scope="col">Début</th>
                  <th scope="col">Fin</th>
                </tr>
              </thead>
              <tbody className={ROWS}>
                {sequences.map((row, index) => (
                  <tr key={index}>
                    <td className="font-semibold">Séquence {index + 1}</td>
                    <td>Trimestre {Math.floor(index / 2) + 1}</td>
                    {(['start_date', 'end_date'] as const).map((field) => (
                      <td key={field}>
                        <input
                          type="date"
                          aria-label={`${field === 'start_date' ? 'Début' : 'Fin'} de la séquence ${index + 1}`}
                          value={row[field]}
                          onChange={(event) => setSequence(index, { [field]: event.target.value })}
                          className={`${FIELD} max-w-44`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Question>
    </>
  )
}
