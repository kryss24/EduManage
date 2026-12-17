import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { queryKeys } from '../api/queryKeys'
import { listSchools } from '../api/resources/schools'
import { useAuth } from '../auth'
import { Button } from './ui'

export function SuperAdminSchoolSelector() {
  const { user, school, setSelectedSchool } = useAuth()
  const [manualId, setManualId] = useState('')

  const schoolsQuery = useQuery({
    queryKey: queryKeys.schools.all({ is_active: true, page_size: 100 }),
    queryFn: () => listSchools({ is_active: true, page_size: 100 }),
    enabled: user?.role === 'SUPER_ADMIN',
  })

  if (user?.role !== 'SUPER_ADMIN') {
    return null
  }

  const schools = schoolsQuery.data?.results ?? []
  if (schools.length > 0 || schoolsQuery.isLoading) {
    return (
      <label className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
        <span className="hidden md:inline font-medium">École active :</span>
        <select
          aria-label="Sélecteur d'école"
          value={school?.id ?? ''}
          disabled={schoolsQuery.isLoading}
          onChange={(event) => {
            const chosen = schools.find((s) => s.id === event.target.value) ?? null
            setSelectedSchool(
              chosen
                ? {
                    id: chosen.id,
                    name: chosen.name,
                    currency: chosen.currency,
                    timezone: chosen.timezone,
                  }
                : null,
            )
          }}
          className="border border-[var(--color-border)] rounded-lg px-2.5 py-1.5 text-xs bg-[var(--color-surface)] text-[var(--color-text)] max-w-52"
        >
          <option value="">Choisir une école...</option>
          {schools.map((option) => (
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
