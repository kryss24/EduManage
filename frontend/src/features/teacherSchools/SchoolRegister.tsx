import type { TeacherSchoolDto } from '../../api/types/teacherSchools'

/** Couverture et dos du registre. */
const COVERS = [
  { cover: '#1f5c63', spine: '#143f44' },
  { cover: '#6b2d38', spine: '#491d25' },
  { cover: '#2f4a7d', spine: '#1f3256' },
  { cover: '#5a4a1f', spine: '#3d3215' },
]

function classesText(names: string[]) {
  if (names.length === 0) return 'Aucune classe pour le moment'
  return `${names.length > 1 ? 'Vos classes' : 'Votre classe'} : ${names.join(', ')}`
}

export function SchoolRegister({
  school,
  index,
  isLast,
  onOpen,
}: {
  school: TeacherSchoolDto
  index: number
  isLast: boolean
  onOpen: () => void
}) {
  const { cover, spine } = COVERS[index % COVERS.length]!
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ouvrir le registre : ${school.name}`}
      className="group flex h-full min-h-65 w-full overflow-hidden rounded-xl text-left shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-primary)] motion-reduce:transform-none"
      style={{ backgroundColor: cover }}
    >
      <span aria-hidden="true" className="w-7 shrink-0 sm:w-8" style={{ backgroundColor: spine }} />
      <span className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
        <span className="mb-3 flex h-7 justify-end">
          {isLast && (
            <span className="rounded-full bg-[var(--color-surface)] px-3 py-1.5 text-xs leading-4 font-medium">
              Dernière école ouverte
            </span>
          )}
        </span>
        <span className="register-label my-auto block rounded-lg px-5 pt-3 pb-4">
          <span className="block text-xl leading-7 font-semibold break-words">{school.name}</span>
          <span className="block text-sm leading-7 text-[var(--color-text-muted)]">
            {school.city}
          </span>
          <span className="mt-7 block text-sm leading-7 font-medium break-words">
            {classesText(school.classrooms)}
          </span>
        </span>
        <span className="mt-4 text-sm font-medium text-white underline underline-offset-4 group-hover:no-underline">
          Ouvrir ce registre
        </span>
      </span>
    </button>
  )
}
