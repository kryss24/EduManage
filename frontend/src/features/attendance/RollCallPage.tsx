import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { RollCallSheetDto } from '../../api/types/attendance'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, EmptyState } from '../../components/ui'
import type { OfflineRecord } from '../offline/records'
import { clock, markText, rollCallPath } from './format'
import { OpenSheet } from './OpenSheet'
import { SheetFrame } from './SheetFrame'
import { useRollCallSheet } from './useRollCall'

/** Feuille d'appel : l'enseignant pour ses cours, la direction pour toute l'école. */
export function RollCallPage() {
  const [params] = useSearchParams()
  const { permissions } = useAuth()
  const target = {
    classroom: params.get('classroom') ?? '',
    date: params.get('date') ?? '',
    start_time: params.get('start') ?? '',
  }
  const { sheet, error, kept, record, isMissing } = useRollCallSheet(target)
  const isDirection = hasFeatureAccess(permissions, 'attendance', 'A')
  const back = isDirection
    ? { to: `/attendance?tab=roll-calls&date=${target.date}`, label: 'Absences' }
    : { to: '/my-lessons', label: 'Mes cours' }

  if (sheet && !sheet.slot.id && !record && sheet.slot.started) {
    return (
      <div className="max-w-xl">
        <OpenSheet key={rollCallPath(target)} sheet={sheet} kept={kept} back={back} />
      </div>
    )
  }
  return (
    <div className="max-w-xl">
      <SheetFrame slot={sheet?.slot} back={back}>
        {!Object.values(target).every(Boolean) ? (
          <EmptyState title="Aucun cours choisi" description="Revenez à la liste pour en choisir un." />
        ) : sheet ? (
          record ? (
            <KeptCall record={record} />
          ) : sheet.slot.id ? (
            <DoneSheet sheet={sheet} isDirection={isDirection} />
          ) : (
            <p className="mt-5 text-sm">
              Ce cours n’a pas encore commencé. Il débute à {sheet.slot.start_time}.
            </p>
          )
        ) : isMissing ? (
          <Alert variant="info" title="Cet appel n’est pas dans ce téléphone">
            Retrouvez du réseau et rouvrez « Mes cours » : vos classes seront gardées pour la
            prochaine coupure.
          </Alert>
        ) : error ? (
          <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
        ) : (
          <p role="status" className="text-sm text-[var(--color-text-muted)]">
            Chargement de la classe...
          </p>
        )}
      </SheetFrame>
    </div>
  )
}

function KeptCall({ record }: { record: OfflineRecord }) {
  return (
    <section className="mt-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm">
      <h2 className="text-base font-semibold">
        {record.state === 'SENT' ? 'Appel envoyé' : 'Appel gardé dans le téléphone'}
      </h2>
      <p className="mt-2">{record.text}</p>
      {record.state === 'WAITING' && (
        <p className="mt-2">
          Il sera envoyé au retour du réseau.{' '}
          <Link to="/my-lessons" className="text-[var(--color-primary)] underline">
            Voir ce qui reste à envoyer
          </Link>
        </p>
      )}
    </section>
  )
}

function DoneSheet({ sheet, isDirection }: { sheet: RollCallSheetDto; isDirection: boolean }) {
  const noted = sheet.pupils.filter((pupil) => pupil.status !== 'PRESENT' || pupil.without_card)
  return (
    <section className="mt-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h2 className="font-semibold">
        Terminé à {clock(sheet.slot.done_at!)} par {sheet.slot.done_by}
      </h2>
      {noted.length === 0 ? (
        <p className="mt-2 text-sm">Tous les élèves étaient présents.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--color-ruling)] text-sm">
          {noted.map((pupil) => (
            <li key={pupil.id} className="flex justify-between gap-3 py-2">
              <span>
                {pupil.last_name} {pupil.first_name}
              </span>
              <span className="font-medium">
                {markText(pupil.status, pupil.late_minutes)}
                {pupil.without_card && ', sans carte'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">
        {isDirection
          ? 'Pour le corriger, choisissez cet appel dans « Appels du jour ».'
          : 'Une erreur ? Demandez à la direction de la corriger.'}
      </p>
    </section>
  )
}
