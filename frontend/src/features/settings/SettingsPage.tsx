import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { SchoolSettingsDto } from '../../api/types/schoolSettings'
import type { ScheduleSettingsDto } from '../../api/types/timetable'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Button, DividerTabs } from '../../components/ui'
import { HonorRollSettingsPanel } from '../honorRolls/HonorRollSettingsPanel'
import { LicencesPanel } from '../licences/LicencesPanel'
import { TemplatesPanel } from '../templates/TemplatesPanel'
import { ScheduleSettingsPanel } from '../timetable/ScheduleSettingsPanel'
import { AcademicYearsSection } from './AcademicYearsSection'
import { AttendancePanel } from './AttendancePanel'
import { CheckInPanel } from './CheckInPanel'
import { IdentityPanel } from './IdentityPanel'
import { LevelsSection } from './LevelsSection'
import { PublisherPanel } from './PublisherPanel'
import { GradesPanel, ParentsPanel, PaymentsPanel, SchoolPanel } from './SchoolRulesPanels'
import { useSchoolSettingsQuery, useUpdateSchoolSettingsMutation } from './schoolSettingsHooks'
import {
  changedKeys,
  TAB_OF_SETTING,
  toDraft,
  toPayload,
  validateDraft,
  type RulesTab,
  type SettingsDraft,
  type SettingsKey,
} from './settingsDraft'
import { UsersSection } from './UsersSection'

type SiteTab = 'licences' | 'publisher'
type SettingsTab = RulesTab | 'identity' | 'templates' | 'honor-rolls' | 'schedule' | 'general' | 'users'

/** Réservés au super administrateur : ils ne dépendent d'aucune école. */
const SITE_TABS: { id: SiteTab; label: string }[] = [
  { id: 'licences', label: 'Licences' },
  { id: 'publisher', label: 'Éditeur du site' },
]

const RULES_PANELS = {
  school: SchoolPanel,
  grades: GradesPanel,
  payments: PaymentsPanel,
  parents: ParentsPanel,
  attendance: AttendancePanel,
  'check-in': CheckInPanel,
}

/** Configuration de l'école. Le profil et le mot de passe sont dans « Mon compte ». */
export function SettingsPage() {
  const { user, school, permissions, effectiveSchoolId } = useAuth()
  const [searchParams] = useSearchParams()
  const settingsQuery = useSchoolSettingsQuery()

  const canManageAcademics = hasFeatureAccess(permissions, 'classrooms', 'A')
  const canManageSchool = hasFeatureAccess(permissions, 'school_settings', 'A')

  const isSuperAdmin = user?.role === 'SUPER_ADMIN'
  const tab = searchParams.get('tab')
  // Sans onglet d'école demandé, le super administrateur arrive sur les réglages d'EduManage
  if (isSuperAdmin && (!effectiveSchoolId || !tab || SITE_TABS.some(({ id }) => id === tab))) {
    return <SiteSettings schoolName={effectiveSchoolId ? school?.name : undefined} />
  }

  // Sans droit sur l'école, il ne reste que le compte personnel.
  if (!canManageAcademics && !canManageSchool) return <Navigate to="/account" replace />

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">
          {isSuperAdmin ? 'Réglages de l’école' : 'Paramètres'}
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          {isSuperAdmin
            ? `Ils ne concernent que ${school?.name ?? 'cette école'}.`
            : 'Les règles de votre école, appliquées partout dans l’application.'}
        </p>
        {isSuperAdmin && (
          <Link to="/settings" className="text-action text-sm text-[var(--color-primary)]">
            Retour aux paramètres globaux
          </Link>
        )}
      </div>

      {settingsQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(settingsQuery.error)}</Alert>
      ) : !settingsQuery.data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des paramètres...
        </p>
      ) : (
        <SettingsBinder
          key={effectiveSchoolId}
          settings={settingsQuery.data}
          canManageAcademics={canManageAcademics}
          canManageSchool={canManageSchool}
        />
      )}
    </div>
  )
}

/** Réglages d'EduManage, les mêmes quelle que soit l'école choisie en haut de la page. */
function SiteSettings({ schoolName }: { schoolName?: string }) {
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

function SettingsBinder({
  settings,
  canManageAcademics,
  canManageSchool,
}: {
  settings: SchoolSettingsDto
  canManageAcademics: boolean
  canManageSchool: boolean
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const updateSettings = useUpdateSchoolSettingsMutation()
  // Seuls les réglages touchés sont retenus : le reste suit toujours le serveur
  const [edits, setEdits] = useState<Partial<SettingsDraft>>({})
  const [errors, setErrors] = useState<Partial<Record<SettingsKey, string>>>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const [schedule, setSchedule] = useState<ScheduleSettingsDto | null>(null)

  const initial = toDraft(settings)
  const draft: SettingsDraft = { ...initial, ...edits }
  const changed = changedKeys(initial, draft)
  const hasChanges = changed.length > 0
  const isUnsaved = hasChanges || schedule !== null

  useEffect(() => {
    if (!isUnsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isUnsaved])

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    ...(canManageSchool
      ? [
          { id: 'school' as const, label: 'Établissement' },
          { id: 'identity' as const, label: 'Identité' },
        ]
      : []),
    ...(canManageAcademics ? [{ id: 'general' as const, label: 'Année et niveaux' }] : []),
    ...(canManageSchool
      ? [
          { id: 'grades' as const, label: 'Notes' },
          { id: 'payments' as const, label: 'Pension et reçus' },
          { id: 'parents' as const, label: 'Espace parent' },
          { id: 'users' as const, label: 'Utilisateurs' },
          { id: 'templates' as const, label: 'Modèles' },
          { id: 'honor-rolls' as const, label: 'Tableaux d’honneur' },
        ]
      : []),
    ...(canManageAcademics ? [{ id: 'schedule' as const, label: 'Horaires et salles' }] : []),
    ...(canManageSchool
      ? [
          { id: 'attendance' as const, label: 'Présences' },
          { id: 'check-in' as const, label: 'Pointage' },
        ]
      : []),
  ]
  const requestedTab = searchParams.get('tab')
  const activeTab = (tabs.find((tab) => tab.id === requestedTab) ?? tabs[0]!).id

  const handleChange = (changes: Partial<SettingsDraft>) => {
    setEdits((current) => ({ ...current, ...changes }))
    setIsSaved(false)
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => !(key in changes))),
    )
  }

  const showErrors = (found: Partial<Record<SettingsKey, string>>) => {
    setErrors(found)
    const first = (Object.keys(found) as SettingsKey[]).find((key) => TAB_OF_SETTING[key])
    if (first && !Object.keys(found).some((k) => TAB_OF_SETTING[k as SettingsKey] === activeTab)) {
      setSearchParams({ tab: TAB_OF_SETTING[first] })
    }
  }

  const handleSave = async () => {
    setSaveError(null)
    const found = validateDraft(draft)
    if (Object.keys(found).length > 0) {
      showErrors(found)
      setSaveError('Corrigez les réglages signalés avant d’enregistrer.')
      return
    }
    try {
      await updateSettings.mutateAsync(toPayload(draft, changed))
      setEdits({})
      setErrors({})
      setIsSaved(true)
    } catch (error) {
      showErrors(extractFieldErrors(error))
      setSaveError(getHumanErrorMessage(error))
    }
  }

  const handleCancel = () => {
    setEdits({})
    setErrors({})
    setSaveError(null)
  }

  const Panel = activeTab in RULES_PANELS ? RULES_PANELS[activeTab as RulesTab] : null

  return (
    <>
      <DividerTabs
        label="Sections des paramètres"
        tabs={tabs}
        active={activeTab}
        onChange={(tab) => setSearchParams({ tab })}
      >
        {Panel && (
          <Panel settings={settings} draft={draft} errors={errors} onChange={handleChange} />
        )}
        {activeTab === 'identity' && <IdentityPanel schoolName={settings.name} />}
        {activeTab === 'general' && (
          <div className="space-y-6">
            <AcademicYearsSection />
            <LevelsSection />
          </div>
        )}
        {activeTab === 'users' && <UsersSection />}
        {activeTab === 'templates' && <TemplatesPanel />}
        {activeTab === 'honor-rolls' && <HonorRollSettingsPanel />}
        {activeTab === 'schedule' && (
          <ScheduleSettingsPanel draft={schedule} onDraft={setSchedule} />
        )}
      </DividerTabs>

      <div className="sticky -bottom-3 z-10 sm:-bottom-6">
        {hasChanges && (
          <div className="flex flex-wrap-reverse items-center gap-x-6 gap-y-2 rounded-t-xl border border-b-0 border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-lg sm:px-6">
            <div className="flex gap-2">
              <Button isLoading={updateSettings.isPending} onClick={() => void handleSave()}>
                Enregistrer
              </Button>
              <Button variant="secondary" onClick={handleCancel}>
                Annuler
              </Button>
            </div>
            <div className="text-sm">
              <p className="font-semibold">
                {changed.length > 1
                  ? `${changed.length} réglages modifiés, pas encore enregistrés`
                  : '1 réglage modifié, pas encore enregistré'}
              </p>
              {saveError && (
                <p role="alert" className="text-[var(--color-danger)]">
                  {saveError}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      <p aria-live="polite" className="text-sm font-medium text-[var(--color-success)]">
        {isSaved && !hasChanges && 'Réglages enregistrés, appliqués à toute l’école.'}
      </p>
    </>
  )
}
