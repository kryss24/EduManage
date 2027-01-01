import type { Dispatch, SetStateAction } from 'react'
import type { ClassroomDto } from '../../api/generated/schema'
import type { StudentGender } from '../../api/types/students'
import { Input } from '../../components/ui'

interface StudentIdentityFieldsProps {
  birthDate: string
  setBirthDate: Dispatch<SetStateAction<string>>
  fieldErrors: Record<string, string>
  gender: StudentGender
  setGender: Dispatch<SetStateAction<StudentGender>>
  classroomId: string
  setClassroomId: Dispatch<SetStateAction<string>>
  /** Élève déjà connu, pas encore réinscrit */
  canBeUnenrolled: boolean
  classrooms: ClassroomDto[]
}

export function StudentIdentityFields({
  birthDate,
  setBirthDate,
  fieldErrors,
  gender,
  setGender,
  classroomId,
  setClassroomId,
  canBeUnenrolled,
  classrooms,
}: StudentIdentityFieldsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <Input
        label="Date de naissance"
        type="date"
        value={birthDate}
        onChange={(e) => setBirthDate(e.target.value)}
        error={fieldErrors.birth_date}
        required
      />

      <div>
        <label
          htmlFor="student-gender"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Sexe
        </label>
        <select
          id="student-gender"
          value={gender}
          onChange={(e) => setGender(e.target.value as StudentGender)}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="M">Masculin</option>
          <option value="F">Féminin</option>
        </select>
        {fieldErrors.gender && (
          <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.gender}</p>
        )}
      </div>

      <div>
        <label
          htmlFor="student-classroom"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Classe
        </label>
        <select
          id="student-classroom"
          value={classroomId}
          onChange={(e) => setClassroomId(e.target.value)}
          required={!canBeUnenrolled}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">
            {canBeUnenrolled ? 'Pas inscrit cette année' : 'Sélectionner une classe...'}
          </option>
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.academic_year_label})
            </option>
          ))}
        </select>
        {fieldErrors.classroom && (
          <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.classroom}</p>
        )}
      </div>
    </div>
  )
}
