import { useQuery } from '@tanstack/react-query'
import { getHumanErrorMessage } from '../../api/errors'
import { queryKeys } from '../../api/queryKeys'
import { getPlatformDashboard } from '../../api/resources/dashboards'
import type { PlatformDashboardDto } from '../../api/types/platform'
import { Alert, Button, SummaryStrip } from '../../components/ui'
import { plural } from './charts/chartFormat'
import { Activation } from './platform/Activation'
import { isInUse } from './platform/insights'
import { ModuleUsage } from './platform/ModuleUsage'
import { SchoolsOverview, Watchlist } from './platform/SchoolsOverview'
import { BusyHours, RoleAdoption } from './platform/UsageCharts'

/** Super administrateur sans école choisie : toutes les écoles d'un coup d'œil. */
export function PlatformDashboard() {
  const query = useQuery({
    queryKey: queryKeys.dashboards.platform(),
    queryFn: getPlatformDashboard,
    refetchOnMount: 'always',
  })
  const data = query.data

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">Tableau de bord</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Comment les écoles se servent d’EduManage</p>
        </div>
        {data && (
          <Button
            variant="secondary"
            className="h-10"
            isLoading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Actualiser
          </Button>
        )}
      </div>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement du tableau de bord...
        </p>
      ) : (
        <PlatformSheet data={data} now={query.dataUpdatedAt} />
      )}
    </div>
  )
}

/** `now` : moment du chargement, pour que les délais ne bougent pas pendant la lecture. */
function PlatformSheet({ data, now }: { data: PlatformDashboardDto; now: number }) {
  const used = data.schools.filter((school) => school.is_active && isInUse(school, now)).length
  const week = (offset: number) =>
    data.roles.reduce((sum, role) => sum + (role.weekly_active.at(offset) ?? 0), 0)
  const accounts = data.roles.reduce((sum, role) => sum + role.accounts_count, 0)
  const change = week(-1) - week(-2)
  const errors = data.modules.reduce((sum, item) => sum + item.errors_count, 0)

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
      <SummaryStrip
        compact
        items={[
          {
            label: 'Écoles utilisées cette semaine',
            value: `${used} sur ${data.active_schools_count}`,
            note:
              data.inactive_schools_count > 0
                ? plural(data.inactive_schools_count, 'désactivée')
                : undefined,
          },
          {
            label: 'Personnes actives cette semaine',
            value: week(-1),
            note: `${change >= 0 ? '+' : '−'}${Math.abs(change)} en une semaine, sur ${plural(accounts, 'compte')}`,
          },
          { label: 'Élèves inscrits', value: data.students_count, note: 'Année en cours' },
          {
            label: 'Enseignants',
            value: data.teachers_count,
            note: `${plural(data.parents_count, 'parent')} avec un compte`,
          },
          { label: 'Erreurs en 30 jours', value: errors },
        ]}
      />
      <div className="grid gap-px border-t border-[var(--color-ruling)] bg-[var(--color-ruling)] lg:grid-cols-5 [&>*]:min-w-0 [&>*]:bg-[var(--color-surface)] [&>*]:p-4 sm:[&>*]:p-6">
        <div className="lg:col-span-3">
          <Activation schools={data.schools} now={now} />
        </div>
        <div className="lg:col-span-2">
          <Watchlist schools={data.schools} now={now} />
        </div>
        <div className="lg:col-span-3">
          <RoleAdoption data={data} />
        </div>
        <div className="lg:col-span-2">
          <BusyHours data={data} />
        </div>
        <div className="lg:col-span-5">
          <ModuleUsage data={data} />
        </div>
        <div className="lg:col-span-5">
          <SchoolsOverview schools={data.schools} now={now} />
        </div>
      </div>
    </div>
  )
}
