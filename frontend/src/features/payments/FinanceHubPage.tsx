import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui'
import { FeesPage } from '../fees/FeesPage'
import { FinancialCenterPanel } from './FinancialCenterPanel'
import { StudentTuitionsPanel } from './StudentTuitionsPanel'

type FinanceTab = 'center' | 'pensions' | 'config'

export function FinanceHubPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab: FinanceTab =
    rawTab === 'pensions' || rawTab === 'config' ? rawTab : 'center'
  const selectedStudent = searchParams.get('student') ?? ''

  const setTab = (tab: FinanceTab, studentId?: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', tab)
      if (studentId) {
        next.set('student', studentId)
      } else if (tab !== 'pensions') {
        next.delete('student')
      }
      return next
    })
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Centre financier</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Encaissements des pensions, suivi des tranches par élève, reçus et configurations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Sections finance">
          <Button
            type="button"
            role="tab"
            aria-selected={activeTab === 'center'}
            size="sm"
            variant={activeTab === 'center' ? 'primary' : 'secondary'}
            onClick={() => setTab('center')}
          >
            Centre financier
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pensions'}
            size="sm"
            variant={activeTab === 'pensions' ? 'primary' : 'secondary'}
            onClick={() => setTab('pensions')}
          >
            Pensions & Encaissements
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={activeTab === 'config'}
            size="sm"
            variant={activeTab === 'config' ? 'primary' : 'secondary'}
            onClick={() => setTab('config')}
          >
            Configuration des tranches
          </Button>
        </div>
      </div>

      {activeTab === 'center' && (
        <FinancialCenterPanel
          onSelectStudent={(studentId) => setTab('pensions', studentId)}
        />
      )}
      {activeTab === 'pensions' && (
        <StudentTuitionsPanel key={selectedStudent || 'default'} initialStudentId={selectedStudent} />
      )}
      {activeTab === 'config' && <FeesPage />}
    </div>
  )
}
