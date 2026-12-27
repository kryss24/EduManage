import { useId, useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { LicenceDto } from '../../api/types/licences'
import { Alert, Button, Input, Modal } from '../../components/ui'
import { hasItem, itemLabel, refusal, type LicenceItem } from './composition'
import { useCreateLicenceMutation, useDeleteLicenceMutation, useUpdateLicenceMutation } from './hooks'

/** Créer (sans `licence`) ou renommer. */
export function LicenceFormModal({
  licence,
  licences,
  onClose,
  onCreated,
}: {
  licence?: LicenceDto
  licences: LicenceDto[]
  onClose: () => void
  onCreated: (created: LicenceDto) => void
}) {
  const formId = useId()
  const [name, setName] = useState(licence?.name ?? '')
  const [base, setBase] = useState('')
  const create = useCreateLicenceMutation()
  const update = useUpdateLicenceMutation()
  const active = licence ? update : create
  const fieldError = active.error ? extractFieldErrors(active.error).name : undefined

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (licence) update.mutate({ id: licence.id, name }, { onSuccess: onClose })
    else create.mutate({ name, modules: [], includes: base ? [base] : [] }, { onSuccess: onCreated })
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={licence ? 'Renommer la licence' : 'Créer une licence'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form={formId} disabled={!name.trim()} isLoading={active.isPending}>
            {licence ? 'Enregistrer' : 'Créer'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Nom de la licence"
          value={name}
          maxLength={60}
          error={fieldError}
          onChange={(event) => {
            active.reset()
            setName(event.target.value)
          }}
        />
        {!licence && licences.length > 0 && (
          <div>
            <label htmlFor={`${formId}-base`} className="mb-1 block text-sm font-medium">
              Contient déjà tout de <span className="font-normal">(facultatif)</span>
            </label>
            <select
              id={`${formId}-base`}
              value={base}
              onChange={(event) => setBase(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm"
            >
              <option value="">Aucune licence</option>
              {licences.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {active.isError && !fieldError && (
          <Alert variant="danger">{getHumanErrorMessage(active.error)}</Alert>
        )}
      </form>
    </Modal>
  )
}

export function DeleteLicenceModal({ licence, onClose }: { licence: LicenceDto; onClose: () => void }) {
  const remove = useDeleteLicenceMutation()
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Supprimer ${licence.name} ?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="danger"
            isLoading={remove.isPending}
            onClick={() => remove.mutate(licence.id, { onSuccess: onClose })}
          >
            Supprimer
          </Button>
        </>
      }
    >
      <p className="text-sm">La licence disparaît. Les modules restent dans la liste de gauche.</p>
      {remove.isError && (
        <Alert variant="danger" className="mt-4">
          {getHumanErrorMessage(remove.error)}
        </Alert>
      )}
    </Modal>
  )
}

/** Au clavier ou au doigt : cocher les licences au lieu de glisser. */
export function PlaceItemModal({
  item,
  licences,
  onToggle,
  onClose,
}: {
  item: LicenceItem
  licences: LicenceDto[]
  onToggle: (licence: LicenceDto, present: boolean) => void
  onClose: () => void
}) {
  const label = itemLabel(item, licences)
  return (
    <Modal isOpen onClose={onClose} title={label} footer={<Button onClick={onClose}>Terminé</Button>}>
      <fieldset>
        <legend className="mb-3 text-sm">Dans quelles licences ?</legend>
        <ul className="space-y-2">
          {licences
            .filter((licence) => !('licence' in item && item.licence === licence.id))
            .map((licence) => {
              const isIn = hasItem(licence, item)
              const reason = isIn ? null : refusal(licence, item, licences)
              return (
                <li key={licence.id}>
                  <label
                    className={`flex min-h-11 items-center gap-3 rounded-lg border border-[#c3cddd] px-3 py-2 text-sm ${reason ? 'text-[var(--color-text-muted)]' : 'cursor-pointer hover:bg-[var(--color-primary-light)]'}`}
                  >
                    <input
                      type="checkbox"
                      checked={isIn}
                      disabled={Boolean(reason)}
                      onChange={(event) => onToggle(licence, event.target.checked)}
                      className="h-4 w-4 shrink-0 accent-[var(--color-primary)]"
                    />
                    <span className="min-w-0 break-words">
                      <span className="font-medium">{licence.name}</span>
                      {reason && <span className="block">{reason}</span>}
                    </span>
                  </label>
                </li>
              )
            })}
        </ul>
        {licences.length === 0 && <p className="text-sm">Créez d’abord une licence.</p>}
      </fieldset>
    </Modal>
  )
}
