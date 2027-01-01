import { useState } from 'react'
import { Segments } from '../../components/ui'
import { currentMonth } from '../payroll/format'
import { useOwnHoursQuery } from '../payroll/hooks'
import { OwnHours } from '../payroll/OwnHours'
import { OwnPayments } from './OwnPayments'

type View = 'hours' | 'payments'

/** Les versements de l'enseignant ; ses heures aussi, s'il est payé à l'heure. */
export function MySalariesPage() {
  const isHourly = Boolean(useOwnHoursQuery(currentMonth()).data?.summary)
  const [view, setView] = useState<View>('hours')
  return (
    <div className="space-y-5">
      <h1 className="text-2xl">Mes salaires</h1>
      {isHourly && (
        <Segments
          label="Mes salaires"
          options={[
            ['hours', 'Mes heures'],
            ['payments', 'Mes versements'],
          ]}
          value={view}
          onChange={setView}
        />
      )}
      {isHourly && view === 'hours' ? <OwnHours /> : <OwnPayments />}
    </div>
  )
}
