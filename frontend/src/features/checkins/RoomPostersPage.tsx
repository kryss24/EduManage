import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { RoomCodeDto } from '../../api/types/checkIns'
import { useAuth } from '../../auth'
import { Alert, Button, EmptyState } from '../../components/ui'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { useRoomCodesQuery } from './hooks'
import { QrCode } from '../../components/QrCode'

/** Affiches A4 à coller près des portes : une salle, ou toutes. */
export function RoomPostersPage() {
  const [params] = useSearchParams()
  const query = useRoomCodesQuery()
  const wanted = params.get('room')
  const rooms = query.data?.filter((room) => !wanted || room.id === wanted)
  const title =
    wanted && rooms?.length === 1 ? `Affiche de la ${rooms[0]!.name}` : 'Affiches des salles'
  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/settings?tab=check-in"
            className="text-action text-sm text-[var(--color-primary)]"
          >
            ← Paramètres
          </Link>
          <h1 className="text-2xl font-bold">{title}</h1>
        </div>
        <Button disabled={!rooms?.length} onClick={() => window.print()}>
          Imprimer
        </Button>
      </div>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !rooms ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des affiches...
        </p>
      ) : rooms.length === 0 ? (
        <EmptyState
          title="Aucune salle"
          description="Revenez aux paramètres pour choisir une salle."
        />
      ) : (
        <>
          {rooms.map((room) => (
            <Poster key={room.id} room={room} />
          ))}
          {/* Copie hors de la page : seule imprimée, une salle par feuille (voir @media print). */}
          {createPortal(
            <div className="receipt-print" aria-hidden="true">
              {rooms.map((room) => (
                <Poster key={room.id} room={room} />
              ))}
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  )
}

function Poster({ room }: { room: RoomCodeDto }) {
  const { school } = useAuth()
  const created = toIsoDate(new Date(room.created_at))
  return (
    <article
      aria-label={room.name}
      className="room-poster mx-auto flex aspect-[210/297] w-full max-w-2xl flex-col items-center justify-between border border-[var(--color-border)] bg-white p-[8%] text-center text-black"
    >
      <p className="text-lg font-semibold">{school?.name}</p>
      <div>
        <p className="text-4xl font-bold sm:text-5xl">{room.name}</p>
        {room.usual_classroom && <p className="mt-2 text-2xl">{room.usual_classroom}</p>}
      </div>
      <div className="w-3/5">
        <QrCode code={room.code} label={`QR de la ${room.name}`} />
      </div>
      <p className="max-w-md text-lg">
        Enseignants : scannez ce QR en arrivant, depuis « Mes cours » dans EduManage.
      </p>
      <p className="text-sm">
        QR créé le {dayAndMonth(created)} {created.slice(0, 4)}. Ne pas photographier ni déplacer.
      </p>
    </article>
  )
}
