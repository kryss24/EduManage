import type { ParentChildDto, ParentSchoolDto } from '../../api/types/parent'

/** À qui et pour qui écrire. La valeur est un élève, ou une école pour une demande générale. */
export function RecipientSelect({
  value,
  childrenList,
  schools,
  onChange,
}: {
  value: string
  childrenList: ParentChildDto[]
  schools: ParentSchoolDto[]
  onChange: (value: string) => void
}) {
  if (childrenList.length === 0 && schools.length < 2) return null
  const childOptions = (list: ParentChildDto[]) =>
    list.map((c) => (
      <option key={c.student_id} value={c.student_id}>
        {c.first_name} {c.last_name} ({c.classroom_name})
      </option>
    ))

  return (
    <div className="mt-4">
      <label htmlFor="support-student" className="block text-sm font-medium">
        {schools.length > 1 ? 'École et enfant concernés' : 'Au sujet de'}
      </label>
      <select
        id="support-student"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="writing-line min-h-11 w-full text-base"
      >
        {schools.length > 1 ? (
          <>
            <option value="" disabled>
              Choisissez à qui écrire
            </option>
            {schools.map((school) => (
              <optgroup key={school.id} label={school.name}>
                {childOptions(childrenList.filter((c) => c.school === school.id))}
                <option value={school.id}>Demande générale à {school.name}</option>
              </optgroup>
            ))}
          </>
        ) : (
          <>
            <option value="">Demande générale</option>
            {childOptions(childrenList)}
          </>
        )}
      </select>
    </div>
  )
}
