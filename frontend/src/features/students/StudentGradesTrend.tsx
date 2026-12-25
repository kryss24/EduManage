import type { UseQueryResult } from '@tanstack/react-query'
import { getHumanErrorMessage } from '../../api/errors'
import type { StudentGradesResponseDto } from '../../api/types/grades'
import type { StudentDetailDto } from '../../api/types/students'
import { ChartCard } from '../../components/ui'

interface StudentGradesTrendProps {
  studentGradesQuery: UseQueryResult<StudentGradesResponseDto, Error>
  gradeSubjectId: string
  student: StudentDetailDto
}

export function StudentGradesTrend({
  studentGradesQuery,
  gradeSubjectId,
  student,
}: StudentGradesTrendProps) {
  return (
    <ChartCard
      title="Évolution des notes par séquence"
      subtitle="Courbe des moyennes pondérées sur l’année en cours"
      badgeLabel={
        studentGradesQuery.data?.average_is_provisional ? 'Provisoire · à valider' : undefined
      }
      type="line"
      labels={(studentGradesQuery.data?.evolution ?? []).map((pt) => pt.label)}
      datasets={[
        {
          label: gradeSubjectId ? 'Note matière (/20)' : 'Moyenne élève (/20)',
          data: (studentGradesQuery.data?.evolution ?? []).map((pt) => pt.average),
          color: '#0b4a9a',
        },
      ]}
      yMin={0}
      yMax={20}
      valueSuffix=" / 20"
      isLoading={studentGradesQuery.isLoading}
      isError={studentGradesQuery.isError}
      errorMessage={
        studentGradesQuery.error ? getHumanErrorMessage(studentGradesQuery.error) : undefined
      }
      emptyMessage="Aucune donnée de séquence disponible pour tracer l’évolution."
      ariaLabel={`Graphique d’évolution des notes de ${student.first_name} ${student.last_name}`}
    />
  )
}
