import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../auth'
import { Alert, DividerTabs } from '../../components/ui'
import { ArrivalsTab } from '../checkins/ArrivalsTab'
import { ChecksTab } from '../checks/ChecksTab'
import { useFindingsQuery } from '../checks/hooks'
import { AbsencesTab } from './AbsencesTab'
import { lastSchoolDate } from './format'
import { useJustificationsQuery } from './hooks'
import { ReasonsTab } from './ReasonsTab'
import { RollCallsTab } from './RollCallsTab'

type Tab = 'absences' | 'reasons' | 'roll-calls' | 'teachers' | 'checks'

/** Absences, motifs des parents, appels, arrivées des enseignants et constats, pour la direction. */
export function AttendancePage() {
  const { effectiveSchoolId } = useAuth()
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Absences</h1>
      {effectiveSchoolId ? (
        <Binder key={effectiveSchoolId} />
      ) : (
        <Alert variant="info" title="Sélection d'école requise">
          Sélectionnez une école dans la barre supérieure pour voir ses absences.
        </Alert>
      )}
    </div>
  )
}

function Binder() {
  const [params, setParams] = useSearchParams()
  const reasons = useJustificationsQuery()
  const waiting = reasons.data?.filter((r) => r.from_parent && r.status === 'PENDING').length
  const toCheck = useFindingsQuery({ closed: false, page: 1 }).data?.open_count
  const tabs: { id: Tab; label: string }[] = [
    { id: 'absences', label: 'Absences et retards' },
    { id: 'reasons', label: waiting ? `Motifs des parents (${waiting})` : 'Motifs des parents' },
    { id: 'roll-calls', label: 'Appels du jour' },
    { id: 'teachers', label: 'Enseignants' },
    { id: 'checks', label: toCheck ? `À vérifier (${toCheck})` : 'À vérifier' },
  ]
  const tab = tabs.find(({ id }) => id === params.get('tab'))?.id ?? 'absences'
  const date = params.get('date') || lastSchoolDate()
  const show = (next: Tab, day = date) => setParams({ tab: next, date: day })
  const setDate = (day: string) => day && show(tab, day)
  return (
    <DividerTabs label="Présences" tabs={tabs} active={tab} onChange={(next) => show(next)}>
      {tab === 'absences' && (
        <AbsencesTab date={date} onDate={setDate} onReasons={() => show('reasons')} />
      )}
      {tab === 'reasons' && <ReasonsTab query={reasons} />}
      {tab === 'roll-calls' && <RollCallsTab key={date} date={date} onDate={setDate} />}
      {tab === 'checks' && <ChecksTab />}
      {tab === 'teachers' && <ArrivalsTab key={date} date={date} onDate={setDate} />}
    </DividerTabs>
  )
}
