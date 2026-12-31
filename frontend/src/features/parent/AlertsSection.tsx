import { useEffect, useId, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { AlertDeviceDto } from '../../api/types/alerts'
import { Alert, Button } from '../../components/ui'
import { getInstallDevice } from '../../pwa/installDevice'
import { isInstalled } from '../../pwa/installPrompt'
import { alertSupport } from '../../pwa/phoneAlerts'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { alertErrorMessage, useAlerts } from './alertsHooks'
import { SheetSection } from './ParentSheet'
import { useParentSchools } from './schools'

const LINK = 'text-action min-h-10 text-sm text-[var(--color-action)]'
const SUBTITLE = 'text-sm font-semibold'

/** Alertes sur cet appareil et sur les autres, dans le profil du parent. */
export function AlertsSection() {
  const { schools } = useParentSchools()
  const alerts = useAlerts()
  const { data } = alerts.query
  const anchor = useRef<HTMLDivElement>(null)
  const isTarget = useLocation().hash === '#alertes' && Boolean(data)
  useEffect(() => {
    if (isTarget) anchor.current?.scrollIntoView?.()
  }, [isTarget])

  if (!data?.publicKey || !schools.some((school) => school.can_message)) return null
  const { publicKey, phone, others } = data
  const isIphone = getInstallDevice() === 'ios'
  const changeError = alerts.stop.error ?? alerts.remove.error ?? alerts.setDiscreet.error
  return (
    <div ref={anchor} id="alertes" className="scroll-mt-4">
      <SheetSection title="Alertes sur le téléphone">
        <div className="space-y-5 text-sm">
          <ThisPhone
            phone={phone}
            onStart={() => alerts.start.mutate(publicKey)}
            onStop={() => alerts.stop.mutate(phone!.id)}
            isPending={alerts.start.isPending || alerts.stop.isPending}
          />
          {alerts.start.isError && (
            <Alert variant="danger">{alertErrorMessage(alerts.start.error)}</Alert>
          )}
          {changeError && <Alert variant="danger">{getHumanErrorMessage(changeError)}</Alert>}
          {phone && (
            <>
              <Trial key={phone.id} test={alerts.test} id={phone.id} />
              <LockScreen
                discreet={phone.discreet}
                onChange={(discreet) => alerts.setDiscreet.mutate({ id: phone.id, discreet })}
              />
            </>
          )}
          {others.length > 0 && (
            <OtherDevices devices={others} onRemove={(id) => alerts.remove.mutate(id)} />
          )}
          {isIphone && !isInstalled() && (
            <div>
              <h3 className={SUBTITLE}>Sur iPhone</h3>
              <p className="mt-1">
                Installez d’abord EduManage sur l’écran d’accueil : bouton Partager, puis Sur
                l’écran d’accueil. Ouvrez ensuite l’application et activez les alertes ici.
              </p>
            </div>
          )}
          <p className="text-[var(--color-text-muted)]">
            Les alertes s’arrêtent quand vous vous déconnectez. Sans alerte, vous retrouvez toujours
            les messages dans Notifications.
          </p>
        </div>
      </SheetSection>
    </div>
  )
}

const here = () => (getInstallDevice() === 'desktop' ? 'Cet ordinateur' : 'Ce téléphone')

const UNAVAILABLE = {
  blocked: 'Alertes bloquées dans les réglages de l’appareil',
  unsupported: 'Ce navigateur ne permet pas les alertes',
  'to-install': 'Application à installer d’abord',
  ready: 'Alertes désactivées',
}

interface ThisPhoneProps {
  phone: AlertDeviceDto | null
  isPending: boolean
  onStart: () => void
  onStop: () => void
}

function ThisPhone({ phone, isPending, onStart, onStop }: ThisPhoneProps) {
  const support = alertSupport()
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className={SUBTITLE}>
            {here()}
          </p>
          <p aria-live="polite" className={phone ? 'text-[var(--color-success)]' : ''}>
            {phone ? 'Alertes activées' : UNAVAILABLE[support]}
          </p>
        </div>
        {(phone || support === 'ready') && (
          <button
            type="button"
            disabled={isPending}
            onClick={phone ? onStop : onStart}
            className={LINK}
          >
            {phone ? 'Désactiver' : 'Activer les alertes'}
          </button>
        )}
      </div>
      <p className="mt-1 text-[var(--color-text-muted)]">
        Vous êtes prévenu quand un de vos enfants est noté absent ou en retard.
      </p>
    </div>
  )
}

function Trial({ id, test }: { id: string; test: ReturnType<typeof useAlerts>['test'] }) {
  return (
    <div className="space-y-2">
      <Button variant="secondary" isLoading={test.isPending} onClick={() => test.mutate(id)}>
        Envoyer un essai
      </Button>
      <p aria-live="polite" className="text-[var(--color-success)]">
        {test.isSuccess && `Un message d’essai vient d’être envoyé sur ${here().toLowerCase()}.`}
      </p>
      {test.isError && <Alert variant="danger">{getHumanErrorMessage(test.error)}</Alert>}
    </div>
  )
}

const DISPLAYS = [
  {
    discreet: false,
    label: 'Le prénom de l’enfant et le message',
    example: '« Marie-Claire est notée absente ce matin. »',
  },
  {
    discreet: true,
    label: 'Un message discret',
    example: '« Vous avez un message de l’école. »',
  },
]

interface LockScreenProps {
  discreet: boolean
  onChange: (discreet: boolean) => void
}

function LockScreen({ discreet, onChange }: LockScreenProps) {
  const name = useId()
  return (
    <fieldset>
      <legend className={SUBTITLE}>Ce qui s’affiche sur l’écran verrouillé</legend>
      {DISPLAYS.map((display) => (
        <label key={display.label} className="mt-2 flex min-h-11 cursor-pointer gap-3">
          <input
            type="radio"
            name={name}
            checked={display.discreet === discreet}
            onChange={() => onChange(display.discreet)}
            className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]"
          />
          <span>
            {display.label}
            <span className="block text-[var(--color-text-muted)]">{display.example}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

interface OtherDevicesProps {
  devices: AlertDeviceDto[]
  onRemove: (id: string) => void
}

function OtherDevices({ devices, onRemove }: OtherDevicesProps) {
  return (
    <div>
      <h3 className={SUBTITLE}>Autres appareils</h3>
      <ul className="divide-y divide-[var(--color-ruling)]">
        {devices.map(({ id, name, created_at }) => {
          const day = new Date(created_at)
          const text = `${name}, activé le ${dayAndMonth(toIsoDate(day))} ${day.getFullYear()}`
          return (
            <li key={id} className="flex items-center justify-between gap-3 py-1">
              {text}
              <button
                type="button"
                aria-label={`Retirer ${text}`}
                onClick={() => onRemove(id)}
                className={LINK}
              >
                Retirer
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
