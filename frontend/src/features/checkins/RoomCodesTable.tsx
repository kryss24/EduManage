import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { renewRoomCode } from '../../api/resources/checkIns'
import type { RoomCodeDto } from '../../api/types/checkIns'
import { Alert, Button, Modal } from '../../components/ui'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { useCheckInsMutation, useRoomCodesQuery } from './hooks'

const ACTION = 'text-action text-[var(--color-primary)]'

/** QR de chaque salle, à imprimer ou à renouveler. */
export function RoomCodesTable() {
  const query = useRoomCodesQuery()
  const [renewing, setRenewing] = useState<RoomCodeDto | null>(null)
  const rooms = query.data
  return (
    <section aria-labelledby="room-codes">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="room-codes"
          className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]"
        >
          QR des salles
        </h2>
        {rooms && rooms.length > 0 && (
          <Link
            to="/settings/room-qr"
            className="inline-flex min-h-10 items-center rounded-lg border border-[var(--color-border)] px-4 text-sm font-medium hover:bg-[var(--color-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            Imprimer tous les QR
          </Link>
        )}
      </div>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !rooms ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des salles...
        </p>
      ) : rooms.length === 0 ? (
        <p className="text-sm">
          Aucune salle.{' '}
          <Link to="/settings?tab=schedule" className="text-[var(--color-primary)] underline">
            Ajoutez-les dans « Horaires et salles »
          </Link>
        </p>
      ) : (
        <>
          <div
            className="relative mt-2 overflow-x-auto rounded-xl border border-[var(--color-border)]"
            tabIndex={0}
            role="group"
            aria-label="Tableau défilant"
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">QR des salles</caption>
              <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)]">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Salle</th>
                  <th scope="col" className="px-4 py-2.5 font-medium max-sm:hidden">
                    Classe habituelle
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">QR créé le</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-ruling)]">
                {rooms.map((room) => (
                  <tr key={room.id}>
                    <th scope="row" className="px-4 py-3 font-medium">{room.name}</th>
                    <td className="px-4 py-3 max-sm:hidden">{room.usual_classroom ?? '—'}</td>
                    <td className="px-4 py-3">
                      {dayAndMonth(toIsoDate(new Date(room.created_at)))}
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap justify-end gap-x-4">
                        <Link
                          to={`/settings/room-qr?room=${room.id}`}
                          aria-label={`Imprimer le QR, ${room.name}`}
                          className={ACTION}
                        >
                          Imprimer
                        </Link>
                        <button
                          type="button"
                          aria-label={`Renouveler le QR, ${room.name}`}
                          onClick={() => setRenewing(room)}
                          className={ACTION}
                        >
                          Renouveler
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-[var(--color-text-muted)]">
            Renouveler un QR rend l’ancien inutilisable : il faut imprimer et afficher le nouveau.
          </p>
        </>
      )}
      {renewing && <RenewModal room={renewing} onClose={() => setRenewing(null)} />}
    </section>
  )
}

function RenewModal({ room, onClose }: { room: RoomCodeDto; onClose: () => void }) {
  const renew = useCheckInsMutation(renewRoomCode)
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Renouveler le QR de ${room.name} ?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            isLoading={renew.isPending}
            onClick={() => renew.mutate(room.id, { onSuccess: onClose })}
          >
            Renouveler
          </Button>
        </>
      }
    >
      <p className="text-sm">
        L’affiche actuelle ne marchera plus. Imprimez la nouvelle et affichez-la avant le prochain
        cours.
      </p>
      {renew.isError && <Alert variant="danger">{getHumanErrorMessage(renew.error)}</Alert>}
    </Modal>
  )
}
