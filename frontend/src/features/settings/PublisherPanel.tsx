import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { PublisherDto, PublisherValues } from '../../api/types/legal'
import { Alert, Button } from '../../components/ui'
import {
  missingKeys,
  REQUIRED_PUBLISHER_KEYS,
  TO_COMPLETE,
  usePublisherQuery,
  useUpdatePublisherMutation,
} from '../legal/publisher'
import { PublisherCard, ToComplete } from '../legal/PublisherText'
import { FIELD_CLASS } from './SettingFields'

const FIELDS: { key: keyof PublisherValues; label: string; max: number; type?: 'email' | 'tel' }[] =
  [
    { key: 'name', label: 'Nom ou raison sociale', max: 150 },
    { key: 'legal_form', label: 'Forme juridique', max: 100 },
    { key: 'address', label: 'Adresse', max: 200 },
    { key: 'city', label: 'Ville', max: 100 },
    { key: 'country', label: 'Pays', max: 100 },
    { key: 'trade_register', label: 'Numéro RCCM', max: 50 },
    { key: 'tax_id', label: 'Numéro de contribuable (NIU)', max: 50 },
    { key: 'publication_director', label: 'Responsable de la publication', max: 150 },
    { key: 'contact_email', label: 'E-mail de contact', max: 254, type: 'email' },
    { key: 'phone', label: 'Téléphone', max: 20, type: 'tel' },
    { key: 'host', label: 'Hébergeur du site, nom et adresse', max: 300 },
  ]

export function PublisherPanel() {
  const { data, error } = usePublisherQuery()
  if (error) return <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
  if (!data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des informations...
      </p>
    )
  }
  return <PublisherForm publisher={data} />
}

function PublisherForm({ publisher }: { publisher: PublisherDto }) {
  const update = useUpdatePublisherMutation()
  const [edits, setEdits] = useState<Partial<PublisherValues>>({})
  const values = { ...publisher, ...edits }
  const errors = update.error ? extractFieldErrors(update.error) : {}
  // Compté sur ce qui est enregistré : c'est ce que montre le site
  const missing = missingKeys(publisher).length
  const hasChanges = FIELDS.some(({ key }) => values[key] !== publisher[key])

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    update.mutate(edits, { onSuccess: () => setEdits({}) })
  }

  return (
    <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <form onSubmit={handleSubmit} noValidate>
        <h2 className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">
          Éditeur du site
        </h2>
        <p className="mb-4 text-sm text-[var(--color-text-muted)]">
          Ces informations s’affichent dans les mentions légales et la politique de confidentialité.
          Elles sont publiques.
        </p>
        {missing > 0 && (
          <Alert variant="warning" className="mb-5">
            {missing > 1
              ? `${missing} informations manquent. Elles s’affichent ${TO_COMPLETE} sur le site.`
              : `1 information manque. Elle s’affiche ${TO_COMPLETE} sur le site.`}
          </Alert>
        )}
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <PublisherField
              key={field.key}
              field={field}
              value={values[field.key]}
              error={errors[field.key]}
              onValue={(value) => {
                update.reset()
                setEdits((current) => ({ ...current, [field.key]: value }))
              }}
            />
          ))}
        </div>
        {update.isError && Object.keys(errors).length === 0 && (
          <Alert variant="danger" className="mt-5">
            {getHumanErrorMessage(update.error)}
          </Alert>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button type="submit" disabled={!hasChanges} isLoading={update.isPending}>
            Enregistrer
          </Button>
          <Link to="/mentions-legales" className="text-action text-sm text-[var(--color-primary)]">
            Voir les mentions légales
          </Link>
          <p role="status" className="text-sm font-medium text-[var(--color-success)]">
            {update.isSuccess && !hasChanges && 'Informations enregistrées.'}
          </p>
        </div>
      </form>
      <section aria-labelledby="publisher-preview">
        <h2
          id="publisher-preview"
          className="font-cursive text-lg leading-loose text-[var(--color-brand-navy)]"
        >
          Aperçu des mentions légales
        </h2>
        <div className="ruled-sheet space-y-4 rounded-xl border border-[#c3cddd] p-4">
          <PublisherCard values={values} />
          <p className="rounded-lg bg-white text-sm break-words">
            Hébergé par {values.host || <ToComplete />}
          </p>
        </div>
      </section>
    </div>
  )
}

function PublisherField({
  field: { key, label, max, type },
  value,
  error,
  onValue,
}: {
  field: (typeof FIELDS)[number]
  value: string
  error?: string
  onValue: (value: string) => void
}) {
  const id = useId()
  const isRequired = REQUIRED_PUBLISHER_KEYS.includes(key)
  return (
    <div className={key === 'host' ? 'sm:col-span-2' : ''}>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
          {!isRequired && (
            <span className="font-normal text-[var(--color-text-muted)]"> (facultatif)</span>
          )}
        </label>
        {isRequired && !value.trim() && (
          <span id={`${id}-tag`} className="shrink-0 text-xs font-semibold text-[#8a3500]">
            À compléter
          </span>
        )}
      </div>
      <input
        id={id}
        type={type ?? 'text'}
        value={value}
        maxLength={max}
        onChange={(event) => onValue(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-tag`}
        className={FIELD_CLASS}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  )
}
