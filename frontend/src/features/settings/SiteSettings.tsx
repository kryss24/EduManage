import { Link, useSearchParams } from 'react-router-dom'
import { DividerTabs } from '../../components/ui'
import { LicencesPanel } from '../licences/LicencesPanel'
import { PublisherPanel } from './PublisherPanel'
import { SITE_TABS } from './siteTabs'

/** Réglages d'EduManage, les mêmes quelle que soit l'école choisie en haut de la page. */
export function SiteSettings({ schoolName }: { schoolName?: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const active = searchParams.get('tab') === 'publisher' ? 'publisher' : 'licences'
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Paramètres globaux</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Ils valent pour tout EduManage, pas pour une école en particulier.
          </p>
        </div>
        {schoolName && (
          <Link
            to="/settings?tab=school"
            className="text-action text-sm text-[var(--color-primary)]"
          >
            Régler {schoolName}
          </Link>
        )}
      </div>
      <DividerTabs
        label="Paramètres globaux"
        tabs={SITE_TABS}
        active={active}
        onChange={(tab) => setSearchParams({ tab })}
      >
        {active === 'publisher' ? <PublisherPanel /> : <LicencesPanel />}
      </DividerTabs>
    </div>
  )
}
