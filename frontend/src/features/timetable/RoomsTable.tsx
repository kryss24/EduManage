import { useState } from 'react'
import type { ListedRoomDto } from '../../api/types/timetable'
import { Alert, Button } from '../../components/ui'
import { newId, roomProblem } from './scheduleDraft'
import { RowAction, SettingsTable, type EditableRows } from './SettingsTable'

const FIELD =
  'min-h-10 w-full min-w-24 rounded-lg border border-[var(--color-border)] bg-white px-2 text-sm'

export function RoomsTable({ rows: rooms, edited, onEdit, onSave }: EditableRows<ListedRoomDto>) {
  const form = { rooms, onSave, onClose: () => onEdit(null) }
  return (
    <div className="space-y-3">
      <SettingsTable caption="Salles" columns={['Salle', 'Places', 'Classe habituelle', 'Actions']}>
        {rooms.map((room) =>
          edited === room.id ? (
            <RoomForm key={room.id} room={room} {...form} />
          ) : (
            <tr key={room.id} className={room.is_active ? '' : 'text-[var(--color-text-muted)]'}>
              <td className="px-4 py-3 font-medium">
                {room.name}
                {!room.is_active && ' (désactivée)'}
              </td>
              <td className="px-4 py-3 tabular-nums">
                {room.capacity ?? '—'}
                <span className="sm:hidden"> places</span>
              </td>
              <td className="px-4 py-3">
                <span className="sm:hidden">Classe habituelle : </span>
                {room.usual_classroom ?? 'Aucune'}
              </td>
              <td className="space-x-4 px-4 py-3 whitespace-nowrap">
                <RowAction label="Modifier" target={room.name} onClick={() => onEdit(room.id)} />
                <RowAction
                  label={room.is_active ? 'Désactiver' : 'Réactiver'}
                  target={room.name}
                  onClick={() => onSave({ ...room, is_active: !room.is_active })}
                />
              </td>
            </tr>
          ),
        )}
        {edited === 'new-room' && <RoomForm {...form} />}
      </SettingsTable>
      {edited !== 'new-room' && (
        <button
          type="button"
          onClick={() => onEdit('new-room')}
          className="text-action text-sm text-[var(--color-primary)]"
        >
          Ajouter une salle
        </button>
      )}
    </div>
  )
}

const EMPTY = { name: '', capacity: null, is_active: true, usual_classroom: null }

function RoomForm({
  room,
  rooms,
  onSave,
  onClose,
}: {
  room?: ListedRoomDto
  rooms: ListedRoomDto[]
  onSave: (room: ListedRoomDto) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<ListedRoomDto>(() => room ?? { id: newId(), ...EMPTY })
  const edit = (changes: Partial<ListedRoomDto>) => setDraft((d) => ({ ...d, ...changes }))
  const ready = { ...draft, name: draft.name.trim() }
  const problem = roomProblem(ready, rooms)
  return (
    <>
      <tr className="bg-[var(--color-primary-light)]/40">
        <td className="px-2 py-2">
          <input
            aria-label="Nom de la salle"
            placeholder="Nom de la salle"
            maxLength={50}
            value={draft.name}
            onChange={(event) => edit({ name: event.target.value })}
            className={FIELD}
          />
        </td>
        <td className="px-2 py-2">
          <input
            type="number"
            min={1}
            aria-label="Places"
            placeholder="Places"
            value={draft.capacity ?? ''}
            onChange={(event) => edit({ capacity: Number(event.target.value) || null })}
            className={FIELD}
          />
        </td>
        <td className="px-4 py-2">{draft.usual_classroom ?? ''}</td>
        <td className="space-x-2 px-2 py-2 whitespace-nowrap">
          <Button
            size="sm"
            disabled={!ready.name || Boolean(problem)}
            onClick={() => onSave(ready)}
          >
            {room ? 'Valider' : 'Ajouter'}
          </Button>
          <Button size="sm" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
        </td>
      </tr>
      {problem && (
        <tr>
          <td colSpan={4} className="p-2">
            <Alert variant="danger">{problem}</Alert>
          </td>
        </tr>
      )}
    </>
  )
}
