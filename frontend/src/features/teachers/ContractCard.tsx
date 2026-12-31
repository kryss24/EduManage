import { useId, useState } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ContractType, TeacherDetailDto } from '../../api/types/teachersSubjects'
import { Alert, Button, Card, CardContent, CardHeader, CardTitle } from '../../components/ui'
import { useTeacherMutations } from './hooks'

const TYPES: { value: ContractType; name: string; detail: string }[] = [
  { value: 'PERMANENT', name: 'Permanent', detail: 'salaire fixe chaque mois.' },
  { value: 'HOURLY', name: 'Vacataire', detail: 'payé à l’heure.' },
]

export function ContractCard({ teacher }: { teacher: TeacherDetailDto }) {
  const id = useId()
  const { updateTeacher } = useTeacherMutations()
  const savedRate = teacher.hourly_rate?.toString() ?? ''
  const [type, setType] = useState(teacher.contract_type)
  const [rate, setRate] = useState(savedRate)
  const isHourly = type === 'HOURLY'
  const amount = Number(rate.replace(/\s/g, ''))
  const isReady = !isHourly || (Number.isInteger(amount) && amount > 0)
  const isChanged = type !== teacher.contract_type || (isHourly && amount !== (teacher.hourly_rate ?? 0))
  const rateError = extractFieldErrors(updateTeacher.error).hourly_rate
  const reset = () => {
    setType(teacher.contract_type)
    setRate(savedRate)
    updateTeacher.reset()
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Contrat</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">Type de contrat</legend>
          {TYPES.map(({ value, name, detail }) => (
            <label
              key={value}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border-2 p-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--color-primary)] ${
                type === value ? 'border-[var(--color-primary)]' : 'border-[var(--color-border)]'
              }`}
            >
              <input
                type="radio"
                name={`${id}-type`}
                checked={type === value}
                onChange={() => setType(value)}
                className="size-4 shrink-0 accent-[var(--color-primary)]"
              />
              <span>
                <strong>{name}</strong> : {detail}
              </span>
            </label>
          ))}
        </fieldset>
        {isHourly && (
          <div>
            <label htmlFor={`${id}-rate`} className="mb-1 block font-medium">
              Taux horaire
            </label>
            <span className="flex items-center gap-3">
              <input
                id={`${id}-rate`}
                inputMode="numeric"
                value={rate}
                onChange={(event) => setRate(event.target.value)}
                aria-invalid={rateError ? true : undefined}
                aria-describedby={`${id}-unit`}
                className="min-h-10 w-36 rounded-lg border border-[var(--color-border)] bg-white px-3 aria-invalid:border-[var(--color-danger)]"
              />
              <span id={`${id}-unit`} className="text-[var(--color-text-muted)]">
                FCFA par heure
              </span>
            </span>
          </div>
        )}
        {updateTeacher.isError && (
          <Alert variant="danger">{rateError ?? getHumanErrorMessage(updateTeacher.error)}</Alert>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={!isChanged || !isReady}
            isLoading={updateTeacher.isPending}
            onClick={() =>
              updateTeacher.mutate({
                id: teacher.id,
                payload: { contract_type: type, ...(isHourly && { hourly_rate: amount }) },
              })
            }
          >
            Enregistrer
          </Button>
          <Button variant="secondary" disabled={!isChanged} onClick={reset}>
            Annuler
          </Button>
          <p aria-live="polite" className="font-medium text-[var(--color-success)]">
            {updateTeacher.isSuccess && !isChanged && 'Contrat enregistré.'}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
