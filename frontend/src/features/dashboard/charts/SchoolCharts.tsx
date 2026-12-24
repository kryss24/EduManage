import type { DashboardGradeProgressDto } from '../../../api/types/dashboards'
import { ChartFigure } from '../ChartFigure'
import { plural, FLOW_OUT, FLOW_IN, type Data } from './chartFormat'
import { Legend, Swatch } from './ChartLegend'

// ---- Élèves par classe ----
export function Headcounts({ data }: Data) {
  const max = Math.max(1, ...data.headcounts.map((c) => c.students_count))

  return (
    <ChartFigure
      title="Élèves par classe"
      columns={['Classe', 'Filles', 'Garçons', 'Total']}
      rows={data.headcounts.map((c) => [
        c.classroom_name,
        c.girls_count,
        c.boys_count,
        c.students_count,
      ])}
      emptyMessage="Aucune classe pour cette année."
    >
      <ul className="space-y-1.5">
        {data.headcounts.map((c) => (
          <li
            key={c.classroom}
            title={`${c.classroom_name} : ${plural(c.girls_count, 'fille')}, ${plural(c.boys_count, 'garçon')}`}
            className="flex items-center gap-3 text-sm"
          >
            <span className="w-14 shrink-0 truncate font-medium">{c.classroom_name}</span>
            <span aria-hidden="true" className="flex h-3 flex-1 gap-0.5 bg-[var(--color-bg)]">
              {[[c.girls_count, FLOW_OUT] as const, [c.boys_count, FLOW_IN] as const].map(
                ([count, color]) => (
                  <span
                    key={color}
                    className="h-full last:rounded-r-[4px]"
                    style={{ width: `${(count / max) * 100}%`, backgroundColor: color }}
                  />
                ),
              )}
            </span>
            <span className="w-7 text-right font-bold tabular-nums">{c.students_count}</span>
          </li>
        ))}
      </ul>
      <Legend
        items={[
          { label: 'Filles', mark: <Swatch color={FLOW_OUT} /> },
          { label: 'Garçons', mark: <Swatch color={FLOW_IN} /> },
        ]}
      />
    </ChartFigure>
  )
}

// ---- Avancement des notes ----
type ProgressStatus = DashboardGradeProgressDto['sequences'][number]['status']

/** Une lettre en plus de la couleur, comme dans un registre d'appel. */
const PROGRESS: Record<ProgressStatus, { label: string; letter: string; className: string }> = {
  PUBLISHED: {
    label: 'Publiées',
    letter: 'P',
    className: 'bg-[var(--color-primary)] text-white',
  },
  VALIDATED: { label: 'Validées', letter: 'V', className: 'bg-[#cfe0f5] text-[#032b61]' },
  SUBMITTED: { label: 'À valider', letter: 'S', className: 'bg-[#ffe3cf] text-[#7a2f00]' },
  OPEN: {
    label: 'En saisie',
    letter: 'E',
    className: 'border border-[#6b7f99] text-[var(--color-text)]',
  },
  EMPTY: { label: 'Vides', letter: '·', className: 'text-[var(--color-text-muted)]' },
}

function ProgressMark({ status }: { status: ProgressStatus }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-xs font-bold ${PROGRESS[status].className}`}
    >
      {PROGRESS[status].letter}
    </span>
  )
}

/** Déjà un tableau : pas besoin d'une seconde version. */
export function GradeRegister({ data }: Data) {
  const sequences = data.grade_progress[0]?.sequences ?? []

  return (
    <section>
      <h2 className="font-cursive text-lg leading-loose text-[var(--color-brand-navy)]">
        Avancement des notes
      </h2>
      {sequences.length === 0 ? (
        <p className="py-3 text-sm text-[var(--color-text-muted)]">
          Aucune séquence ou aucune classe avec des élèves cette année.
        </p>
      ) : (
        <>
          <table className="mt-2 w-full text-center text-sm">
            <caption className="sr-only">Avancement des notes par classe et par séquence</caption>
            <thead className="border-b border-[var(--color-ruling)] text-xs text-[var(--color-text-muted)]">
              <tr>
                <th scope="col" className="py-1.5 text-left font-medium">
                  Classe
                </th>
                {sequences.map((s) => (
                  <th key={s.sequence} scope="col" className="font-medium">
                    <span className="sr-only">Séquence </span>
                    {s.sequence_number}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-ruling)]">
              {data.grade_progress.map((row) => (
                <tr key={row.classroom}>
                  <th scope="row" className="py-1 text-left font-medium">
                    {row.classroom_name}
                  </th>
                  {row.sequences.map((s) => (
                    <td
                      key={s.sequence}
                      title={`${row.classroom_name}, séquence ${s.sequence_number} : ${PROGRESS[s.status].label.toLowerCase()}`}
                      className="py-1"
                    >
                      <ProgressMark status={s.status} />
                      <span className="sr-only">{PROGRESS[s.status].label}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <Legend
            items={(Object.keys(PROGRESS) as ProgressStatus[]).map((status) => ({
              label: PROGRESS[status].label,
              mark: <ProgressMark status={status} />,
            }))}
          />
        </>
      )}
    </section>
  )
}
