import { Button, Card, CardContent } from '../ui'
import { DEMO_ACCOUNT_PRESETS, DEMO_PASSWORD } from '../../mocks/seed'

interface DemoAccountsCardProps {
  onSelectAccount: (email: string, password: string) => void
  disabled?: boolean
}

export function DemoAccountsCard({ onSelectAccount, disabled = false }: DemoAccountsCardProps) {
  return (
    <Card>
      <CardContent className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[var(--color-text)]">
            Comptes de démonstration (mode simulation)
          </p>
          <span className="text-[11px] text-[var(--color-text-muted)]">Connexion en 1 clic</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DEMO_ACCOUNT_PRESETS.map((preset) => (
            <Button
              key={preset.email}
              variant="secondary"
              size="sm"
              disabled={disabled}
              onClick={() => onSelectAccount(preset.email, DEMO_PASSWORD)}
              className="justify-start text-left"
              title={`${preset.email} (${preset.schoolName})`}
            >
              <span className="truncate">{preset.label}</span>
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
