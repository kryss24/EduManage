import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { printStudentCards } from '../../api/resources/documentTemplates'
import type { PreviousCardDto } from '../../api/types/badges'
import type { StudentDetailDto } from '../../api/types/students'
import { Alert, Button, Input } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { longDay, toIsoDate } from '../../utils/week'
import { clock } from '../attendance/format'
import { CardFront } from '../studentCards/CardFront'
import { useCardDesign } from '../studentCards/hooks'
import { useSchoolContent } from '../templates/useSchoolContent'
import { useCardsMutation, usePupilCardQuery, useReplaceCard } from './hooks'

const fullDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

/** Carte d'élève : l'imprimer, ou remplacer celle qui est perdue. */
export function PupilCardSection({ student }: { student: StudentDetailDto }) {
  const query = usePupilCardQuery(student.id)
  const { design } = useCardDesign()
  const school = useSchoolContent()
  const [isReplacing, setIsReplacing] = useState(false)
  const [message, setMessage] = useState('')
  const print = useCardsMutation(() =>
    printStudentCards({
      classroom: student.current_enrollment!.classroom,
      students: [student.id],
      both_sides: false,
      per_page: 10,
      crop_marks: true,
    }),
  )
  const card = query.data
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  // Sans l'offre qui a le scan, une carte s'imprime depuis « Cartes d'élève »
  if (!card?.active || !student.current_enrollment) return null
  const { current, previous } = card
  const lastRead = current?.last_read_at
  return (
    <section aria-labelledby="pupil-card" className="space-y-5">
      <h2 id="pupil-card" className="text-lg font-semibold">
        Carte d’élève
      </h2>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="max-w-[400px]">
          <CardFront student={student} design={design} school={school} code={current?.code} />
        </div>
        <div className="space-y-5 pt-1">
          <div className="space-y-2 text-sm">
            <p>
              {current
                ? `Carte en service depuis le ${fullDate(current.created_at)}.`
                : 'Pas encore de carte cette année. Elle sera créée à la première impression.'}
            </p>
            {current && (
              <p className="text-[var(--color-text-muted)]">
                {lastRead
                  ? `Dernier scan : ${longDay(toIsoDate(new Date(lastRead))).toLowerCase()} à ${clock(lastRead)}.`
                  : 'Jamais scannée.'}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              isLoading={print.isPending}
              onClick={() =>
                print.mutate(undefined, {
                  onSuccess: ({ blob, filename }) => triggerBlobDownload(blob, filename),
                })
              }
            >
              Imprimer la carte
            </Button>
            {current && !isReplacing && (
              <Button
                variant="secondary"
                className="!border-[var(--color-primary)] !text-[var(--color-primary)]"
                onClick={() => {
                  setMessage('')
                  setIsReplacing(true)
                }}
              >
                Déclarer la carte perdue
              </Button>
            )}
          </div>
          {print.isError && <Alert variant="danger">{getHumanErrorMessage(print.error)}</Alert>}
          <p role="status" className="text-sm font-medium text-[var(--color-success)] empty:hidden">
            {message}
          </p>
        </div>
      </div>
      {isReplacing && (
        <ReplaceForm
          student={student}
          onDone={() => {
            setIsReplacing(false)
            setMessage('Nouvelle carte créée. Il reste à l’imprimer.')
          }}
          onClose={() => setIsReplacing(false)}
        />
      )}
      {previous.length > 0 && <PreviousCards cards={previous} />}
    </section>
  )
}

interface ReplaceFormProps {
  student: StudentDetailDto
  onDone: () => void
  onClose: () => void
}

function ReplaceForm({ student, onDone, onClose }: ReplaceFormProps) {
  const [remark, setRemark] = useState('')
  const replace = useReplaceCard()
  return (
    <form
      aria-labelledby="replace-card"
      onSubmit={(event) => {
        event.preventDefault()
        replace.mutate({ student: student.id, remark: remark.trim() }, { onSuccess: onDone })
      }}
      className="max-w-3xl rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6"
    >
      <h3 id="replace-card" className="text-lg font-semibold">
        Remplacer la carte de {student.first_name} ?
      </h3>
      <p className="mt-2 text-sm text-[var(--color-text-muted)]">
        L’ancienne carte sera refusée au prochain scan. Une nouvelle carte sera créée : il faudra
        l’imprimer. En attendant, l’enseignant note l’élève à la main.
      </p>
      <div className="mt-4 max-w-md">
        <Input
          label="Remarque (facultatif)"
          maxLength={200}
          value={remark}
          onChange={(event) => setRemark(event.target.value)}
        />
      </div>
      {replace.isError && (
        <div className="mt-4">
          <Alert variant="danger">{getHumanErrorMessage(replace.error)}</Alert>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <Button type="submit" isLoading={replace.isPending}>
          Remplacer la carte
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Annuler
        </Button>
      </div>
    </form>
  )
}

function PreviousCards({ cards }: { cards: PreviousCardDto[] }) {
  return (
    <div className="max-w-3xl">
      <h3 id="previous-cards" className="mb-3 text-lg font-semibold">
        Anciennes cartes
      </h3>
      <div
        className="relative overflow-x-auto rounded-xl border border-[var(--color-border)]"
        tabIndex={0}
        role="group"
        aria-label="Tableau défilant"
      >
        <table aria-labelledby="previous-cards" className="w-full text-left text-sm">
          <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)]">
            <tr>
              {['Créée le', 'Remplacée le', 'Remarque', 'Par'].map((title) => (
                <th key={title} scope="col" className="px-4 py-2.5 font-medium">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-ruling)] bg-[var(--color-surface)]">
            {cards.map((card) => (
              <tr key={card.id}>
                <td className="px-4 py-3 whitespace-nowrap">{fullDate(card.created_at)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{fullDate(card.ended_on)}</td>
                <td className="px-4 py-3">{card.remark || '—'}</td>
                <td className="px-4 py-3">{card.replaced_by ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
