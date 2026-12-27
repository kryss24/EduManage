import type { PlatformDashboardDto } from '../../../api/types/platform'
import { moduleInfo } from '../../../config/modules'

const SLOW_MS = 1000
const number = new Intl.NumberFormat('fr-FR')
const seconds = (ms: number) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(ms / 1000)} s`

/** Ce qui sert, ce qui ne sert pas, et ce qui marche mal : par module, comme dans les licences. */
export function ModuleUsage({ data }: { data: PlatformDashboardDto }) {
  const rows = [...data.modules].sort(
    (a, b) => b.schools_count - a.schools_count || b.actions_count - a.actions_count,
  )
  const alert = 'font-semibold text-[var(--color-red-ink)]'
  return (
    <section aria-labelledby="platform-modules">
      <h2
        id="platform-modules"
        className="font-cursive text-lg leading-loose text-[var(--color-brand-navy)]"
      >
        Modules, usage et qualité
      </h2>
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <caption className="sr-only">Usage et qualité de chaque module sur 30 jours</caption>
          <thead className="border-b border-[var(--color-ruling)] text-xs text-[var(--color-text-muted)]">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">Module</th>
              <th scope="col" className="w-1/3 py-2 pr-3 font-medium">Écoles qui s’en servent</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Actions</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Erreurs</th>
              <th scope="col" className="py-2 text-right font-medium">Réponse</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-ruling)]">
            {rows.map((row) => (
              <tr key={row.module}>
                <th scope="row" className="py-2 pr-3 font-medium">{moduleInfo(row.module).label}</th>
                <td className="py-2 pr-3">
                  {row.schools_count === 0 ? (
                    <span className="text-[#8a3500]">Personne pour l’instant</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-3 flex-1 bg-[var(--color-bg)]">
                        <span
                          className="block h-full rounded-r-[4px] bg-[var(--color-primary)]"
                          style={{ width: `${(row.schools_count / data.active_schools_count) * 100}%` }}
                        />
                      </span>
                      <span className="tabular-nums">
                        {row.schools_count} sur {data.active_schools_count}
                      </span>
                    </span>
                  )}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{number.format(row.actions_count)}</td>
                <td className={`py-2 pr-3 text-right tabular-nums ${row.errors_count > 0 ? alert : ''}`}>
                  {number.format(row.errors_count)}
                </td>
                <td
                  className={`py-2 text-right tabular-nums ${(row.response_ms ?? 0) > SLOW_MS ? alert : ''}`}
                >
                  {row.response_ms === null ? '—' : seconds(row.response_ms)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-[var(--color-text-muted)]">
        Sur 30 jours. Réponse : 95 % des demandes au serveur aboutissent en moins de temps. En rouge,
        plus d’une seconde ou des erreurs.
      </p>
    </section>
  )
}
