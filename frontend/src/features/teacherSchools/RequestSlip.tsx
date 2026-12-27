import { useState } from 'react'
import { Button } from '../../components/ui'

/** Demande d'une école, glissée dans le cahier. Refuser demande une confirmation. */
export function RequestSlip({
  title,
  schoolName,
  studentNames,
  post,
  isPending,
  onAnswer,
}: {
  title: string
  schoolName: string
  /** Demande faite à un parent : les élèves concernés. Sinon, à un enseignant. */
  studentNames?: string[]
  /** Poste de direction ou de caisse proposé. */
  post?: string
  isPending: boolean
  onAnswer: (accept: boolean) => void
}) {
  const [refusing, setRefusing] = useState(false)
  const several = (studentNames?.length ?? 0) > 1
  const children = several ? 'ces enfants' : 'cet enfant'
  const advice = studentNames
    ? `Acceptez seulement si vous connaissez ${children}.`
    : 'Acceptez seulement si vous y travaillez.'
  const denial = !studentNames
    ? 'Je n’y travaille pas'
    : several
      ? 'Ce ne sont pas mes enfants'
      : 'Ce n’est pas mon enfant'

  return (
    <section
      aria-label={`Demande de ${schoolName}`}
      className="flex flex-col justify-between gap-4 rounded-r-lg border border-l-4 border-[var(--color-border)] border-l-[var(--color-accent)] bg-[var(--color-surface)] p-5 shadow-sm sm:flex-row sm:items-center sm:p-6"
    >
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm break-words text-[var(--color-text-muted)]">
          <strong className="text-[var(--color-text)]">{schoolName}</strong>{' '}
          {studentNames
            ? `vous a indiqué comme parent de ${new Intl.ListFormat('fr').format(studentNames)}`
            : post
              ? `vous propose le poste : ${post}.`
              : 'vous a inscrit comme enseignant.'}{' '}
          {refusing ? 'Si vous refusez, l’école devra refaire sa demande.' : advice}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-4">
        <Button
          type="button"
          variant={refusing ? 'danger' : 'primary'}
          className="min-h-11"
          isLoading={isPending}
          onClick={() => onAnswer(!refusing)}
        >
          {refusing ? 'Oui, refuser' : 'Accepter'}
        </Button>
        <button
          type="button"
          onClick={() => setRefusing(!refusing)}
          className="text-action min-h-11 text-sm text-[var(--color-text-muted)]"
        >
          {refusing ? 'Revenir' : denial}
        </button>
      </div>
    </section>
  )
}
