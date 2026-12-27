import type { PublisherDto, PublisherValues } from '../../api/types/legal'
import { TO_COMPLETE, usePublisherQuery } from './publisher'

export function ToComplete() {
  return (
    <mark className="rounded whitespace-nowrap bg-[var(--color-accent)]/15 px-1 font-semibold text-[#8a3500]">
      {TO_COMPLETE}
    </mark>
  )
}

/** Une information de l'éditeur, ou la marque [À COMPLÉTER] tant qu'elle manque. */
export function PublisherValue({ field }: { field: keyof PublisherValues }) {
  const { data } = usePublisherQuery()
  return data?.[field] || <ToComplete />
}

export function PublisherEmail() {
  const email = usePublisherQuery().data?.contact_email
  if (!email) return <ToComplete />
  return (
    <a href={`mailto:${email}`} className="text-[var(--color-primary)] underline">
      {email}
    </a>
  )
}

const LINES: [field: keyof PublisherValues, label: string, required: boolean][] = [
  ['name', 'Éditeur', true],
  ['legal_form', 'Forme juridique', false],
  ['address', 'Adresse', true],
  ['city', 'Ville', true],
  ['country', 'Pays', true],
  ['trade_register', 'Numéro RCCM', false],
  ['tax_id', 'Numéro de contribuable (NIU)', false],
  ['publication_director', 'Responsable de la publication', true],
  ['contact_email', 'E-mail', true],
  ['phone', 'Téléphone', false],
]

/** Fiche de l'éditeur. Une ligne facultative vide n'apparaît pas. */
export function PublisherCard({ values }: { values: PublisherValues | PublisherDto | undefined }) {
  return (
    <dl className="@container divide-y divide-[#c3cddd] rounded-lg border border-[#c3cddd] bg-white text-sm">
      {LINES.filter(([field, , required]) => required || values?.[field]).map(([field, label]) => (
        <div key={field} className="grid gap-x-4 px-4 py-2.5 @md:grid-cols-[12rem_1fr]">
          <dt className="font-semibold">{label}</dt>
          <dd className="break-words">{values?.[field] || <ToComplete />}</dd>
        </div>
      ))}
    </dl>
  )
}
