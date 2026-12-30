import type { ClassMinimumDto } from '../../api/types/honorRolls'

interface MinimumInputProps {
  id?: string
  label?: string
  value: string
  isInvalid: boolean
  onChange: (value: string) => void
}

export function MinimumInput({ id, label, value, isInvalid, onChange }: MinimumInputProps) {
  return (
    <span className="flex items-center gap-2 text-sm">
      <input
        id={id}
        aria-label={label}
        inputMode="decimal"
        value={value}
        aria-invalid={isInvalid || undefined}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-10 w-20 rounded-lg border border-[var(--color-border)] bg-white px-3 aria-invalid:border-[var(--color-danger)]"
      />
      <span className="text-[var(--color-text-muted)]">/ 20</span>
    </span>
  )
}

interface ClassMinimumsProps {
  classrooms: ClassMinimumDto[]
  /** Texte saisi par classe ; `null` : celle de l'école */
  values: Record<string, string | null>
  schoolMinimum: string
  isInvalid: (text: string) => boolean
  onChange: (classroom: string, text: string | null) => void
}

export function ClassMinimums(props: ClassMinimumsProps) {
  const { classrooms, values, schoolMinimum, isInvalid, onChange } = props
  if (classrooms.length === 0) return null
  return (
    <>
      <h4 className="mb-2 text-sm font-medium text-[var(--color-text-muted)]">Par classe</h4>
      <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-muted)]">
              <th scope="col" className="w-1/3 px-4 py-2.5 font-medium">
                Classe
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Moyenne minimale
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-ruling)]">
            {classrooms.map(({ id, name }) => {
              const text = values[id] ?? null
              return (
                <tr key={id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    {name}
                  </th>
                  <td className="px-4 py-2">
                    <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      {text === null ? (
                        <span className="text-[var(--color-text-muted)]">
                          Comme l’école : {schoolMinimum}
                        </span>
                      ) : (
                        <MinimumInput
                          label={`Moyenne minimale pour ${name}`}
                          value={text}
                          isInvalid={isInvalid(text)}
                          onChange={(value) => onChange(id, value)}
                        />
                      )}
                      <button
                        type="button"
                        aria-label={
                          text === null
                            ? `Changer pour ${name}`
                            : `Reprendre celle de l’école pour ${name}`
                        }
                        onClick={() => onChange(id, text === null ? schoolMinimum : null)}
                        className="text-action cursor-pointer text-[var(--color-primary)]"
                      >
                        {text === null ? 'Changer' : 'Reprendre celle de l’école'}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
