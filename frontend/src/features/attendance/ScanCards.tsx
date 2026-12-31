import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { PupilMarkDto, RollCallSlotDto } from '../../api/types/attendance'
import { Button, PersonAvatar } from '../../components/ui'
import { useQrScanner } from '../checkins/useQrScanner'
import { clock } from './format'
import { lateAt, nameOf, type RollDraft } from './rollDraft'

const CORNERS = [
  'top-3 left-3 border-t-2 border-l-2',
  'top-3 right-3 border-t-2 border-r-2',
  'bottom-3 left-3 border-b-2 border-l-2',
  'right-3 bottom-3 border-r-2 border-b-2',
]
const SHOWN = 5

interface Props {
  slot: RollCallSlotDto
  pupils: PupilMarkDto[]
  lateAfter: number
  draft: RollDraft
  onScan: (student: string, code: string) => void
  onCancel: (student: string) => void
  /** Page de l'appel */
  back: string
  onContinue: () => void
}

/** Les élèves passent leur carte devant le téléphone ; la photo permet de vérifier. */
export function ScanCards(props: Props) {
  const { slot, pupils, lateAfter, draft, onScan, onCancel, back, onContinue } = props
  const [message, setMessage] = useState('')
  const [showsHelp, setShowsHelp] = useState(false)

  const read = (code: string) => {
    const pupil = pupils.find((p) => p.card_code && p.card_code === code.trim().toUpperCase())
    if (!pupil) {
      setMessage(
        `Cette carte n’est pas celle d’un élève de ${slot.classroom.name}, ou elle a été remplacée.`,
      )
      return
    }
    if (draft.scans[pupil.id]) return setMessage(`${nameOf(pupil)} est déjà scanné.`)
    navigator.vibrate?.(80)
    setMessage('')
    onScan(pupil.id, pupil.card_code!)
  }
  const { video, state } = useQrScanner(true, read, true)

  const scanned = Object.entries(draft.scans)
    .map(([id, scan]) => ({ pupil: pupils.find((p) => p.id === id)!, at: scan.at }))
    .filter((row) => row.pupil)
    .sort((a, b) => b.at.localeCompare(a.at))
  const [last, ...before] = scanned
  const textOf = (at: string) => {
    const late = lateAt(at, slot.start_time, lateAfter)
    return `${late ? `en retard de ${late} min` : 'présent'}, ${clock(at)}`
  }

  return (
    <>
      <Link to={back} className="text-action text-sm text-[var(--color-primary)]">
        ← Appel
      </Link>
      <h1 className="text-[1.75rem]">Scanner les cartes</h1>
      <p className="mt-1 font-bold">
        {slot.label}, {slot.classroom.name}
      </p>
      <p className="text-sm text-[var(--color-text-muted)]">
        {slot.start_time} - {slot.end_time}
      </p>
      {state === 'refused' || state === 'missing' ? (
        <p role="status" className="mt-4 text-sm">
          {state === 'refused'
            ? 'L’accès à la caméra est refusé. Autorisez-la pour ce site dans les réglages du navigateur, ou faites l’appel à la main.'
            : 'La caméra ne s’ouvre pas sur cet appareil. Faites l’appel à la main.'}
        </p>
      ) : (
        <div className="relative mt-4 h-48 w-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-[#0b1c30]">
          <video
            ref={video}
            muted
            playsInline
            aria-label="Image de la caméra"
            className="size-full object-cover"
          />
          {CORNERS.map((corner) => (
            <span key={corner} aria-hidden="true" className={`absolute size-6 border-white ${corner}`} />
          ))}
        </div>
      )}
      <p role="alert" className="mt-2 text-sm font-medium text-[#a63b00] empty:hidden">
        {message}
      </p>
      <div role="status">
        {last ? (
          <div className="mt-4 flex items-center gap-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
            <PersonAvatar
              key={last.pupil.id}
              firstName={last.pupil.first_name}
              lastName={last.pupil.last_name}
              photoUrl={last.pupil.photo_url}
              size="card"
            />
            <div className="min-w-0 flex-1">
              <p className="text-lg leading-6 font-bold wrap-anywhere">{nameOf(last.pupil)}</p>
              <p className="mt-0.5 text-sm text-[var(--color-text-muted)] first-letter:uppercase">
                {textOf(last.at)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCancel(last.pupil.id)}
              aria-label={`Annuler le scan de ${nameOf(last.pupil)}`}
              className="text-action shrink-0 px-2 text-sm font-medium text-[var(--color-primary)]"
            >
              Annuler
            </button>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--color-text-muted)]">
            {state === 'starting' ? 'Ouverture de la caméra...' : 'Présentez le QR d’une carte.'}
          </p>
        )}
        <p className="mt-5 text-sm font-semibold">
          {scanned.length} {scanned.length > 1 ? 'élèves scannés' : 'élève scanné'} sur{' '}
          {pupils.length}
        </p>
      </div>
      {before.length > 0 && (
        <section aria-labelledby="last-scans" className="mt-5">
          <h2 id="last-scans" className="text-sm font-semibold text-[var(--color-text-muted)]">
            Derniers scans
          </h2>
          <ul className="mt-2.5 divide-y divide-[var(--color-ruling)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            {before.slice(0, SHOWN).map(({ pupil, at }) => (
              <li key={pupil.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                <PersonAvatar
                  firstName={pupil.first_name}
                  lastName={pupil.last_name}
                  photoUrl={pupil.photo_url}
                />
                {nameOf(pupil)}, {textOf(at)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="sticky -bottom-3 z-10 mt-5 flex flex-col items-center gap-1 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-1 pt-3 pb-3 sm:-bottom-6">
        <Button className="h-12 w-full text-base" onClick={onContinue}>
          Continuer vers l’appel
        </Button>
        <button
          type="button"
          aria-expanded={showsHelp}
          onClick={() => setShowsHelp(!showsHelp)}
          className="text-action text-sm font-medium text-[var(--color-primary)]"
        >
          Un élève n’a pas sa carte ?
        </button>
        {showsHelp && (
          <p className="text-center text-sm">
            Continuez vers l’appel : vous pourrez le noter présent à la main.
          </p>
        )}
      </div>
    </>
  )
}
