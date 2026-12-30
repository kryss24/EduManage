import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import * as api from '../../api/resources/timetable'
import type { ListedRoomDto } from '../../api/types/timetable'
import { Alert, Button } from '../../components/ui'
import { useTimetableMutation } from './hooks'
import { RowAction, SettingsTable } from './SettingsTable'

const FIELD =
  'min-h-10 w-full min-w-24 rounded-lg border border-[var(--color-border)] bg-white px-2 text-sm'

export function RoomsTable({ rooms }: { rooms: ListedRoomDto[] }) {
  /** Ligne en cours de saisie : son identifiant, ou `new`. */
  const [edited, setEdited] = useState<string | null>(null)
  const toggle = useTimetableMutation(api.saveRoom)
  const close = () => setEdited(null)
  return (
    <div className="space-y-3">
      {toggle.isError && <Alert variant="danger">{getHumanErrorMessage(toggle.error)}</Alert>}
      <SettingsTable caption="Salles" columns={['Salle', 'Places', 'Classe habituelle', 'Actions']}>
        {rooms.map((room) =>
          edited === room.id ? (
            <RoomForm key={room.id} room={room} onClose={close} />
          ) : (
            <tr key={room.id} className={room.is_active ? '' : 'text-[var(--color-text-muted)]'}>
              <td className="px-4 py-3 font-medium">
                {room.name}
                {!room.is_active && ' (désactivée)'}
              </td>
              <td className="px-4 py-3 tabular-nums">{room.capacity ?? '—'}
                <span className="sm:hidden"> places</span></td>
              <td className="px-4 py-3">
                <span className="sm:hidden">Classe habituelle : </span>
                {room.usual_classroom ?? 'Aucune'}
              </td>
              <td className="space-x-4 px-4 py-3 whitespace-nowrap">
                <RowAction label="Modifier" target={room.name} onClick={() => setEdited(room.id)} />
                <RowAction
                  label={room.is_active ? 'Désactiver' : 'Réactiver'}
                  target={room.name}
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: room.id, is_active: !room.is_active })}
                />
              </td>
            </tr>
          ),
        )}
        {edited === 'new' && <RoomForm onClose={close} />}
      </SettingsTable>
      {edited !== 'new' && (
        <button
          type="button"
          onClick={() => setEdited('new')}
          className="text-action text-sm text-[var(--color-primary)]"
        >
          Ajouter une salle
        </button>
      )}
    </div>
  )
}

function RoomForm({ room, onClose }: { room?: ListedRoomDto; onClose: () => void }) {
  const [name, setName] = useState(room?.name ?? '')
  const [capacity, setCapacity] = useState(room?.capacity?.toString() ?? '')
  const save = useTimetableMutation(api.saveRoom)
  const handleSave = () =>
    save.mutate(
      { id: room?.id, name: name.trim(), capacity: capacity ? Number(capacity) : null },
      { onSuccess: onClose },
    )
  return (
    <>
      <tr className="bg-[var(--color-primary-light)]/40">
        <td className="px-2 py-2">
          <input
            aria-label="Nom de la salle"
            placeholder="Nom de la salle"
            maxLength={50}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={FIELD}
          />
        </td>
        <td className="px-2 py-2">
          <input
            type="number"
            min={1}
            aria-label="Places"
            placeholder="Places"
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
            className={FIELD}
          />
        </td>
        <td className="px-4 py-2">{room?.usual_classroom ?? ''}</td>
        <td className="space-x-2 px-2 py-2 whitespace-nowrap">
          <Button
            size="sm"
            disabled={!name.trim()}
            isLoading={save.isPending}
            onClick={handleSave}
          >
            {room ? 'Enregistrer' : 'Ajouter'}
          </Button>
          <Button size="sm" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
        </td>
      </tr>
      {save.isError && (
        <tr>
          <td colSpan={4} className="p-2">
            <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>
          </td>
        </tr>
      )}
    </>
  )
}
