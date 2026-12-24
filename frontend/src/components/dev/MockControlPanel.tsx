import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth'
import { getDefaultHomeRoute } from '../../config/navigation'
import {
  getSimulationConfig,
  resetMockDb,
  setSimulationConfig,
  type ErrorSimulationMode,
} from '../../mocks/db'
import { DEMO_ACCOUNT_PRESETS, DEMO_PASSWORD } from '../../mocks/seed'
import { Button } from '../ui'

export function MockControlPanel() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [config, setConfig] = useState(() => getSimulationConfig())
  const [switching, setSwitching] = useState(false)

  const handleLatencyChange = (latencyMs: number) => {
    setSimulationConfig({ latencyMs })
    setConfig(getSimulationConfig())
  }

  const handleErrorModeChange = (errorMode: ErrorSimulationMode) => {
    setSimulationConfig({ errorMode })
    setConfig(getSimulationConfig())
  }

  const [networkCut, setNetworkCut] = useState(!navigator.onLine)

  // L'application lit `navigator.onLine` comme dans la réalité : elle ignore tout de la simulation
  const handleNetworkToggle = (cut: boolean) => {
    if (cut) {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    } else {
      Reflect.deleteProperty(navigator, 'onLine')
    }
    setNetworkCut(cut)
    window.dispatchEvent(new Event(cut ? 'offline' : 'online'))
  }

  const handleConflictToggle = (gradeConflict: boolean) => {
    setSimulationConfig({ gradeConflict })
    setConfig(getSimulationConfig())
  }

  const handleReset = () => {
    resetMockDb()
    queryClient.clear()
  }

  const handleSwitchAccount = async (email: string) => {
    setSwitching(true)
    try {
      const role = await login(email, DEMO_PASSWORD)
      navigate(getDefaultHomeRoute(role), { replace: true })
    } finally {
      setSwitching(false)
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {!open ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setConfig(getSimulationConfig())
            setOpen(true)
          }}
          className="shadow-md border-green-300"
        >
          Panneau simulation
        </Button>
      ) : (
        <div className="w-80 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl shadow-xl p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-[var(--color-text)]">Panneau de simulation (Dev)</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              aria-label="Fermer le panneau de simulation"
            >
              Fermer
            </button>
          </div>

          <div>
            <label className="block font-medium text-[var(--color-text-muted)] mb-1">
              Changer de compte démo
            </label>
            <div className="grid grid-cols-1 gap-1">
              {DEMO_ACCOUNT_PRESETS.map((preset) => (
                <button
                  key={preset.email}
                  type="button"
                  disabled={switching}
                  onClick={() => void handleSwitchAccount(preset.email)}
                  className="text-left px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-muted)] truncate"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="sim-latency"
                className="block font-medium text-[var(--color-text-muted)] mb-1"
              >
                Latence
              </label>
              <select
                id="sim-latency"
                value={config.latencyMs}
                onChange={(e) => handleLatencyChange(Number(e.target.value))}
                className="w-full border border-[var(--color-border)] rounded px-2 py-1 bg-[var(--color-surface)]"
              >
                <option value={0}>0 ms</option>
                <option value={120}>120 ms</option>
                <option value={400}>400 ms</option>
                <option value={1500}>1500 ms</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="sim-error"
                className="block font-medium text-[var(--color-text-muted)] mb-1"
              >
                Erreur simulée
              </label>
              <select
                id="sim-error"
                value={config.errorMode}
                onChange={(e) => handleErrorModeChange(e.target.value as ErrorSimulationMode)}
                className="w-full border border-[var(--color-border)] rounded px-2 py-1 bg-[var(--color-surface)]"
              >
                <option value="none">Aucune</option>
                <option value="server-500">Erreur 500</option>
                <option value="forbidden-403">Erreur 403</option>
                <option value="network-error">Coupure réseau</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={networkCut}
              onChange={(e) => handleNetworkToggle(e.target.checked)}
            />
            Couper le réseau
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.gradeConflict}
              onChange={(e) => handleConflictToggle(e.target.checked)}
            />
            Créer un conflit à la prochaine synchronisation
          </label>

          <Button variant="danger" size="sm" onClick={handleReset} className="w-full">
            Réinitialiser les données mock
          </Button>
        </div>
      )}
    </div>
  )
}
