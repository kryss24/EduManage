import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { StudentDetailDto } from '../../api/types/students'
import { PersonAvatar, Badge, Button } from '../../components/ui'
import { GENDER_LABELS } from '../../utils/formatters'

interface StudentHeaderProps {
  student: StudentDetailDto
  canWrite: boolean
  setPhotoOpen: Dispatch<SetStateAction<boolean>>
  setEditOpen: Dispatch<SetStateAction<boolean>>
}

export function StudentHeader({
  student,
  canWrite,
  setPhotoOpen,
  setEditOpen,
}: StudentHeaderProps) {
  return (
    <div>
      <Link
        to="/students"
        className="text-sm font-medium text-[var(--color-primary)] hover:underline"
      >
        ← Retour aux élèves
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PersonAvatar
            firstName={student.first_name}
            lastName={student.last_name}
            photoUrl={student.photo_url}
            size="lg"
          />
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-text)]">
              {student.first_name} {student.last_name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <Badge variant="neutral">{student.matricule}</Badge>
              <Badge variant="info">{GENDER_LABELS[student.gender]}</Badge>
              {student.is_active !== undefined && (
                <Badge variant={student.is_active ? 'success' : 'neutral'}>
                  {student.is_active ? 'Actif' : 'Inactif'}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => setPhotoOpen(true)}>
              Mettre à jour la photo
            </Button>
            <Button type="button" onClick={() => setEditOpen(true)}>
              Modifier le dossier
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
