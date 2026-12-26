import { shortSchoolName, useParentSchools } from './schools'

/** Étiquette de cahier : de quelle école vient ce qui suit. */
export function SchoolLabel({ schoolId, name }: { schoolId: string; name: string }) {
  const { ink, paper } = useParentSchools().colorOf(schoolId)
  return (
    <span
      className="mb-1 inline-block max-w-full rounded border px-2 py-0.5 text-xs font-semibold break-words"
      style={{ color: ink, backgroundColor: paper, borderColor: `${ink}55` }}
    >
      {name}
    </span>
  )
}

/** Nom court précédé d'un carré de la couleur de l'école. */
export function SchoolMark({ schoolId, name }: { schoolId: string; name: string }) {
  const { ink } = useParentSchools().colorOf(schoolId)
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="h-2 w-2 rounded-xs" style={{ backgroundColor: ink }} />
      {shortSchoolName(name)}
    </span>
  )
}
