import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { LicenceDto } from '../../api/types/licences'
import { ActionIcon, Alert } from '../../components/ui'
import { itemLabel, withItem, type LicenceItem } from './composition'
import type { Dragged } from './dragging'
import { useLicencesQuery, useUpdateLicenceMutation } from './hooks'
import { LicenceColumn } from './LicenceColumn'
import { DeleteLicenceModal, LicenceFormModal, PlaceItemModal } from './LicenceModals'
import { LicencePalette } from './LicencePalette'

/** Paramètres du super administrateur : composer les licences. Rien n'est encore appliqué. */
export function LicencesPanel() {
  const { data, error } = useLicencesQuery()
  return (
    <div>
      <h2 className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">Licences</h2>
      <p className="mb-4 text-sm text-[var(--color-text-muted)]">
        Glissez un module dans une licence. Chaque changement est enregistré aussitôt.
      </p>
      <Alert variant="info" className="mb-6">
        Préparation seulement : ces licences ne changent encore rien pour les écoles.
      </Alert>
      {error ? (
        <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
      ) : data ? (
        <LicenceBoard licences={data} />
      ) : (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des licences...
        </p>
      )}
    </div>
  )
}

type Dialog =
  | { kind: 'create' }
  | { kind: 'rename' | 'delete'; licence: LicenceDto }
  | { kind: 'place'; item: LicenceItem }

const showColumn = (id: string) => {
  const column = document.getElementById(`licence-${id}`)
  column?.scrollIntoView({ block: 'nearest', inline: 'center' })
  column?.focus({ preventScroll: true })
}

function LicenceBoard({ licences }: { licences: LicenceDto[] }) {
  const update = useUpdateLicenceMutation()
  const [dragged, setDragged] = useState<Dragged | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [message, setMessage] = useState('')
  const close = () => setDialog(null)

  const setItem = async (licence: LicenceDto, item: LicenceItem, present: boolean) => {
    await update.mutateAsync({ id: licence.id, ...withItem(licence, item, present) })
    const label = itemLabel(item, licences)
    setMessage(present ? `« ${label} » ajouté à ${licence.name}.` : `« ${label} » retiré de ${licence.name}.`)
  }
  // L'erreur est affichée par `update.error`
  const run = (work: Promise<void>) => void work.catch(() => setMessage(''))

  const handleRemove = ({ item, from }: Dragged) => {
    const source = licences.find((licence) => licence.id === from)
    setDragged(null)
    if (source) run(setItem(source, item, false))
  }

  const handleDrop = (target: LicenceDto) => {
    if (!dragged) return
    const { item, from } = dragged
    const source = licences.find((licence) => licence.id === from)
    setDragged(null)
    // D'une colonne à l'autre : retiré de la première seulement si l'ajout a réussi
    const move = async () => {
      await setItem(target, item, true)
      if (source) await update.mutateAsync({ id: source.id, ...withItem(source, item, false) })
    }
    run(move())
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <LicencePalette
        licences={licences}
        dragged={dragged}
        onDrag={setDragged}
        onPick={(item) => setDialog({ kind: 'place', item })}
        onRemove={handleRemove}
        onCreate={() => setDialog({ kind: 'create' })}
        onShow={showColumn}
      />
      <div className="min-w-0 lg:sticky lg:top-0">
        {update.isError && (
          <Alert variant="danger" className="mb-3">
            {getHumanErrorMessage(update.error)}
          </Alert>
        )}
        <p role="status" className="mb-2 min-h-5 text-sm font-medium text-[var(--color-success)]">
          {!update.isError && message}
        </p>
        <div className="ruled-sheet flex items-stretch gap-4 overflow-x-auto rounded-xl border border-[#c3cddd] p-4">
          {licences.map((licence) => (
            <LicenceColumn
              key={licence.id}
              licence={licence}
              licences={licences}
              dragged={dragged}
              onDrag={setDragged}
              onDropItem={handleDrop}
              onRemove={handleRemove}
              onRename={() => setDialog({ kind: 'rename', licence })}
              onDelete={() => setDialog({ kind: 'delete', licence })}
            />
          ))}
          <button
            type="button"
            onClick={() => setDialog({ kind: 'create' })}
            className="flex min-h-40 w-56 shrink-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#a9b8cf] bg-white/70 text-sm font-medium text-[var(--color-action)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
          >
            <ActionIcon name="add" className="h-6 w-6" />
            Nouvelle colonne
          </button>
        </div>
      </div>

      {(dialog?.kind === 'create' || dialog?.kind === 'rename') && (
        <LicenceFormModal
          licence={dialog.kind === 'rename' ? dialog.licence : undefined}
          licences={licences}
          onClose={close}
          onCreated={(created) => {
            close()
            setMessage(`Licence ${created.name} créée.`)
          }}
        />
      )}
      {dialog?.kind === 'delete' && <DeleteLicenceModal licence={dialog.licence} onClose={close} />}
      {dialog?.kind === 'place' && (
        <PlaceItemModal
          item={dialog.item}
          licences={licences}
          onToggle={(licence, present) => run(setItem(licence, dialog.item, present))}
          onClose={close}
        />
      )}
    </div>
  )
}
