import { getHumanErrorMessage } from '../../api/errors'
import { unlinkPhone } from '../../api/resources/checkIns'
import type { ShiftDto, TeacherArrivalsDto } from '../../api/types/checkIns'
import { Alert, Button, Card, CardContent, CardHeader, CardTitle } from '../../components/ui'
import { dayAndMonth, longDay, toIsoDate } from '../../utils/week'
import { monthSummary, shiftText } from './format'
import { useCheckInsMutation, useTeacherArrivalsQuery } from './hooks'

/** Sur la fiche d'un enseignant : son téléphone de pointage et ses arrivées du mois. */
export function TeacherArrivals({ teacher }: { teacher: string }) {
  const query = useTeacherArrivalsQuery(teacher)
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data?.active) return null
  return (
    <>
      <PhoneCard teacher={teacher} data={query.data} />
      <MonthCard month={query.data.month} shifts={query.data.results} />
    </>
  )
}

function PhoneCard({ teacher, data }: { teacher: string; data: TeacherArrivalsDto }) {
  const unlink = useCheckInsMutation(unlinkPhone)
  const { phone, results } = data
  const last = results.find((shift) => shift.arrived_at && !shift.noted_reason)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Téléphone de pointage</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          {phone
            ? `${phone.name}, lié le ${dayAndMonth(toIsoDate(new Date(phone.linked_at)))}.`
            : 'Aucun téléphone lié : le prochain utilisé pour pointer le sera.'}
          {last && ` Dernier pointage : ${longDay(last.date)} à ${last.arrived_at}.`}
        </p>
        {phone && (
          <>
            <p className="text-[var(--color-text-muted)]">
              L’enseignant pointe avec un seul téléphone. S’il en change, déliez l’ancien : le
              prochain téléphone utilisé sera lié.
            </p>
            <Button
              variant="secondary"
              isLoading={unlink.isPending}
              onClick={() => unlink.mutate(teacher)}
            >
              Délier ce téléphone
            </Button>
          </>
        )}
        {unlink.isError && <Alert variant="danger">{getHumanErrorMessage(unlink.error)}</Alert>}
      </CardContent>
    </Card>
  )
}

function MonthCard({ month, shifts }: { month: string; shifts: ShiftDto[] }) {
  const name = new Date(`${month}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long' })
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Arrivées {/^[aeiouéè]/i.test(name) ? `d’${name}` : `de ${name}`}</CardTitle>
        {shifts.length > 0 && (
          <p className="text-sm text-[var(--color-text-muted)]">{monthSummary(shifts)}</p>
        )}
      </CardHeader>
      <CardContent>
        {shifts.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">Aucune arrivée attendue ce mois-ci.</p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Arrivées du mois</caption>
              <thead className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                <tr>
                  {['Jour', 'Attendu', 'Arrivée', 'État'].map((title) => (
                    <th key={title} scope="col" className="py-2 pr-4 font-medium">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-ruling)]">
                {shifts.map((shift) => (
                  <tr key={`${shift.date}-${shift.start_time}`}>
                    <td className="py-2.5 pr-4 first-letter:uppercase">{longDay(shift.date)}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{shift.start_time}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{shift.arrived_at ?? '—'}</td>
                    <td className="py-2.5">
                      <span
                        className={
                          shift.state === 'ON_TIME' ? 'font-medium text-[var(--color-primary)]' : ''
                        }
                      >
                        {shiftText(shift)}
                      </span>
                      {shift.noted_reason && (
                        <span className="block text-xs text-[var(--color-text-muted)]">
                          Notée par la direction : {shift.noted_reason}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
