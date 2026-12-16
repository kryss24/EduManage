import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth'
import { resolveApiMode } from '../config/env'
import type { AuthSchool } from '../types/auth'
import { Button } from './ui'

export function SuperAdminSchoolSelector() {
  const { user, school, setSelectedSchool } = useAuth()
  const [devSchools, setDevSchools] = useState<AuthSchool[]>([])
  const [manualId, setManualId] = useState('')

  useEffect(() => {
    if (import.meta.env.DEV && resolveApiMode() === 'mock') {
      void import('../mocks/db').then(({ mockDb }) => {
        setDevSchools(
          mockDb.schools.map((s) => ({
            id: s.id,
            name: s.name,
            currency: s.currency,
            timezone: s.timezone,
          })),
        )
      })
    }
  }, [])

  if (user?.role !== 'SUPER_ADMIN') {
    return null
  }

  if (devSchools.length > 0) {
    return (
      <label className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
        <span className="hidden md:inline font-medium">École active :</span>
        <select
          aria-label="Sélecteur d'école"
          value={school?.id ?? ''}
          onChange={(event) => {
            const chosen = devSchools.find((s) => s.id === event.target.value) ?? null
            setSelectedSchool(chosen)
          }}
          className="border border-[var(--color-border)] rounded-lg px-2.5 py-1.5 text-xs bg-[var(--color-surface)] text-[var(--color-text)] max-w-52"
        >
          <option value="">Choisir une école...</option>
          {devSchools.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
    )
  }

  const handleManualSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = manualId.trim()
    if (!trimmed) {
      setSelectedSchool(null)
      return
    }
    setSelectedSchool({
      id: trimmed,
      name: `École (${trimmed.slice(0, 8)})`,
      currency: 'XAF',
      timezone: 'Africa/Douala',
    })
  }

  return (
    <form onSubmit={handleManualSubmit} className="flex items-center gap-1.5 text-xs">
      <input
        type="text"
        aria-label="Identifiant de l'école (X-School-Id)"
        placeholder="UUID école (X-School-Id)"
        value={manualId}
        onChange={(e) => setManualId(e.target.value)}
        className="border border-[var(--color-border)] rounded-lg px-2 py-1 text-xs w-44 bg-[var(--color-surface)]"
      />
      <Button type="submit" size="sm" variant="secondary">
        Appliquer
      </Button>
    </form>
  )
}
