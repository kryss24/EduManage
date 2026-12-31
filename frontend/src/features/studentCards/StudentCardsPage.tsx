import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { printStudentCards } from '../../api/resources/documentTemplates'
import { useAuth } from '../../auth'
import { Alert, Button, EmptyState } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { useSchoolContent } from '../templates/useSchoolContent'
import { SAMPLE_CODE } from '../templates/example'
import { usePupilCardQuery } from '../badges/hooks'
import { useCardDesign, useClassroomStudentsQuery } from './hooks'
import { PrintPanel, type PrintOptions } from './PrintPanel'
import { StudentCard } from './StudentCard'

export function StudentCardsPage() {
  const { effectiveSchoolId } = useAuth()
  if (effectiveSchoolId) return <StudentCards key={effectiveSchoolId} />
  return (
    <Alert variant="info" title="Sélection d'école requise">
      Sélectionnez une école dans la barre supérieure pour imprimer ses cartes.
    </Alert>
  )
}

const cards = (count: number) => (count > 1 ? `les ${count} cartes` : 'la carte')

function StudentCards() {
  const { activeYear } = useAcademicContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [isWithoutPhoto, setIsWithoutPhoto] = useState(false)
  const [options, setOptions] = useState<PrintOptions>({
    both_sides: false,
    per_page: 10,
    crop_marks: true,
  })
  const school = useSchoolContent()
  const { design, templateId } = useCardDesign()
  const classrooms =
    useClassroomsQuery({ academic_year: activeYear?.id, page_size: 100 }).data?.results ?? []
  const classroom = searchParams.get('classroom') ?? classrooms[0]?.id ?? ''
  const query = useClassroomStudentsQuery(classroom)
  const print = useMutation({
    mutationFn: (students?: string[]) =>
      printStudentCards({ classroom, ...options, ...(students && { students }) }),
    onSuccess: ({ blob, filename }) => triggerBlobDownload(blob, filename),
  })

  const students = query.data ?? []
  const hasScan = usePupilCardQuery(students[0]?.id).data?.active ?? false
  const hasQr = design.zones.some((zone) => zone.key === 'qr_code')
  const withoutPhoto = students.filter((student) => !student.photo_url || student.photo_refused)
  const shown = isWithoutPhoto ? withoutPhoto : students
  const count = selected.size || students.length

  const chooseClassroom = (id: string) => {
    setSearchParams({ classroom: id }, { replace: true })
    setSelected(new Set())
    setIsWithoutPhoto(false)
    print.reset()
  }
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Cartes d’élève</h1>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <span className="text-[var(--color-text-muted)]">Classe</span>
            <select
              value={classroom}
              onChange={(event) => chooseClassroom(event.target.value)}
              className="min-h-10 rounded-lg border border-[var(--color-border)] bg-white px-3 font-medium"
            >
              {classrooms.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={templateId ? `/settings/templates/${templateId}` : '/settings?tab=templates'}
            className="inline-flex min-h-10 items-center rounded-lg border border-[var(--color-border)] bg-white px-4 text-sm font-medium hover:border-[var(--color-primary)]"
          >
            Modifier le modèle
          </Link>
          <Button
            disabled={students.length === 0}
            isLoading={print.isPending}
            onClick={() => print.mutate(selected.size ? [...selected] : undefined)}
          >
            Imprimer {cards(count)}
          </Button>
        </div>
      </div>
      {print.isError && <Alert variant="danger">{getHumanErrorMessage(print.error)}</Alert>}
      {query.isError && <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>}
      {hasScan && (
        <p className="text-sm text-[var(--color-text-muted)]">
          {hasQr
            ? 'Chaque carte est imprimée avec son propre QR, à scanner pendant l’appel. Les cartes imprimées avant n’en ont pas : réimprimez-les.'
            : 'Votre modèle n’a pas de QR : ces cartes ne pourront pas être scannées. Ajoutez-le avec « Modifier le modèle ».'}
        </p>
      )}
      {withoutPhoto.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-lg bg-[var(--color-warning-light)] px-4 py-2 text-sm">
          <p>
            {withoutPhoto.length > 1
              ? `${withoutPhoto.length} élèves n’ont pas de photo. Leur carte sera imprimée sans photo.`
              : 'Un élève n’a pas de photo. Sa carte sera imprimée sans photo.'}
          </p>
          <button
            type="button"
            aria-pressed={isWithoutPhoto}
            onClick={() => setIsWithoutPhoto(!isWithoutPhoto)}
            className="text-action cursor-pointer font-medium text-[var(--color-primary)]"
          >
            {isWithoutPhoto ? 'Voir toute la classe' : 'Voir ces élèves'}
          </button>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        {query.isPending && classroom ? (
          <p role="status" className="text-sm text-[var(--color-text-muted)]">
            Chargement des élèves...
          </p>
        ) : shown.length === 0 ? (
          <EmptyState title="Aucun élève dans cette classe" />
        ) : (
          <ul className="grid gap-x-4 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((student) => (
              <StudentCard
                key={student.id}
                student={student}
                design={design}
                school={school}
                sampleCode={hasScan ? SAMPLE_CODE : undefined}
                isSelected={selected.has(student.id)}
                isPrinting={print.isPending}
                onToggle={() => toggle(student.id)}
                onPrint={() => print.mutate([student.id])}
              />
            ))}
          </ul>
        )}
        <PrintPanel options={options} count={count} onChange={setOptions} />
      </div>
    </div>
  )
}
