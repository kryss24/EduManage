import { useSearchParams } from 'react-router-dom'
import { hasFeatureAccess, useAuth } from '../../auth'
import { DividerTabs } from '../../components/ui'
import { HoursTab } from '../payroll/HoursTab'
import { FeesPage } from '../fees/FeesPage'
import { BalancePanel } from '../reports/BalancePanel'
import { ReportsPanel } from '../reports/ReportsPanel'
import { SalariesPanel } from '../salaries/SalariesPanel'
import { FinancialCenterPanel } from './FinancialCenterPanel'
import { StudentTuitionsPanel } from './StudentTuitionsPanel'

type FinanceTab = 'center' | 'pensions' | 'salaries' | 'hours' | 'reports' | 'balance' | 'config'

export function FinanceHubPage() {
  const { permissions } = useAuth()
  const canReadSalaries = hasFeatureAccess(permissions, 'teacher_salaries', 'L')
  const canReadReports = hasFeatureAccess(permissions, 'financial_reports', 'L')

  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab: FinanceTab =
    rawTab === 'pensions' ||
    rawTab === 'config' ||
    ((rawTab === 'salaries' || rawTab === 'hours') && canReadSalaries) ||
    ((rawTab === 'reports' || rawTab === 'balance') && canReadReports)
      ? rawTab
      : 'center'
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
            Encaissements des pensions, salaires, rapports financiers, reçus et configurations.
          </p>
        </div>
      </div>

      <DividerTabs
        label="Sections finance"
        tabs={[
          { id: 'center', label: 'Centre financier' },
          { id: 'pensions', label: 'Pensions & Encaissements' },
          ...(canReadSalaries
            ? [
                { id: 'salaries' as const, label: 'Salaires' },
                { id: 'hours' as const, label: 'Heures' },
              ]
            : []),
          ...(canReadReports
            ? [
                { id: 'reports' as const, label: 'Rapports financiers' },
                { id: 'balance' as const, label: 'Bilan' },
              ]
            : []),
          { id: 'config', label: 'Configuration des tranches' },
        ]}
        active={activeTab}
        onChange={(tab) => setTab(tab)}
        flush={activeTab === 'center'}
      >
      {activeTab === 'center' && (
        <FinancialCenterPanel
          onSelectStudent={(studentId) => setTab('pensions', studentId)}
        />
      )}
      {activeTab === 'pensions' && (
        <StudentTuitionsPanel key={selectedStudent || 'default'} initialStudentId={selectedStudent} />
      )}
      {activeTab === 'salaries' && canReadSalaries && <SalariesPanel />}
      {activeTab === 'hours' && canReadSalaries && <HoursTab />}
      {activeTab === 'reports' && canReadReports && <ReportsPanel />}
      {activeTab === 'balance' && canReadReports && <BalancePanel />}
      {activeTab === 'config' && <FeesPage />}
      </DividerTabs>
    </div>
  )
}
