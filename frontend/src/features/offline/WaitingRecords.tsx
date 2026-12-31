import { useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { Button } from '../../components/ui'
import { deleteRecord } from './records'
import { syncPending } from './sync'
import { useOfflineRecords } from './useOfflineAttendance'
import { useIsOnline } from './useOfflineGrids'

/** Appels et arrivées gardés dans le téléphone, avec leur état. */
export function WaitingRecords() {
  const { user, effectiveSchoolId } = useAuth()
  const isOnline = useIsOnline()
  const [isSending, setIsSending] = useState(false)
  const [message, setMessage] = useState('')
  const records = useOfflineRecords().filter((record) => record.state !== 'SENT')
  const waiting = records.filter((record) => record.state === 'WAITING').length
  if (!records.length) return null

  const send = async () => {
    setIsSending(true)
    setMessage('')
    const answered = await syncPending(user!.id, { force: true })
    setIsSending(false)
    if (!answered) setMessage('Le serveur ne répond pas. Tout reste ici et repartira tout seul.')
  }
  return (
    <section aria-labelledby="to-send">
      <h2 id="to-send" className="text-lg leading-8 font-semibold">
        À envoyer ({waiting})
      </h2>
      <div className="mt-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 text-sm">
        <ul className="divide-y divide-[var(--color-ruling)]">
          {records.map((record) => (
            <li key={record.id} className="py-2.5 first:pt-0">
              <div className="flex items-start justify-between gap-3">
                <p>
                  {record.text}
                  {record.school.id !== effectiveSchoolId && ` (${record.school.name})`}
                </p>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    record.state === 'REFUSED'
                      ? 'bg-[var(--color-danger-light)] text-[var(--color-red-ink)]'
                      : 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                  }`}
                >
                  {record.state === 'REFUSED' ? 'Refusé' : 'En attente'}
                </span>
              </div>
              {record.state === 'REFUSED' && (
                <p className="mt-1">
                  {record.message} En cas de doute, prévenez la direction.{' '}
                  <button
                    type="button"
                    aria-label={`Effacer : ${record.text}`}
                    onClick={() => void deleteRecord(record.id)}
                    className="text-action font-medium text-[var(--color-primary)]"
                  >
                    Effacer
                  </button>
                </p>
              )}
            </li>
          ))}
        </ul>
        {waiting > 0 && (
          <>
            <p className="pt-1 pb-3 text-[var(--color-text-muted)]">
              Gardez ce téléphone et ne vous déconnectez pas avant l’envoi.
            </p>
            <Button
              variant="secondary"
              className="w-full"
              disabled={!isOnline}
              isLoading={isSending}
              onClick={() => void send()}
            >
              Envoyer maintenant
            </Button>
          </>
        )}
        <p role="status" className="text-sm empty:hidden">
          {message}
        </p>
      </div>
    </section>
  )
}
