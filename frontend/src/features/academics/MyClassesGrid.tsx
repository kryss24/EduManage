import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { ClassroomDto } from '../../api/generated/schema'
import { Card, Badge, CardContent, Button } from '../../components/ui'

interface MyClassesGridProps {
  classrooms: ClassroomDto[]
  activeClassroom: ClassroomDto | undefined
  setSelectedClassroomId: Dispatch<SetStateAction<string>>
}

export function MyClassesGrid({
  classrooms,
  activeClassroom,
  setSelectedClassroomId,
}: MyClassesGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {classrooms.map((classroom) => (
        <Card key={classroom.id} className="overflow-hidden">
          <div className="h-20 bg-sky-100 border-b border-[var(--color-border)] px-5 flex items-center justify-between">
            <div>
              <Badge variant="info">{classroom.level_name}</Badge>
              <h2 className="mt-1 text-lg font-bold text-[var(--color-text)]">{classroom.name}</h2>
            </div>
            <Badge variant="neutral">{classroom.academic_year_label}</Badge>
          </div>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--color-text-muted)]">Élèves</p>
              <p className="text-base font-semibold text-[var(--color-text)]">
                {classroom.students_count}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                size="sm"
                variant={activeClassroom?.id === classroom.id ? 'primary' : 'secondary'}
                onClick={() => setSelectedClassroomId(classroom.id)}
              >
                Classement
              </Button>
              <Link
                to={`/classrooms/${classroom.id}`}
                className="text-sm font-medium text-[var(--color-primary)] hover:underline"
              >
                Consulter →
              </Link>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
