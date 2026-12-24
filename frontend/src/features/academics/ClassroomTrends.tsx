import type { UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { ClassroomDto } from '../../api/generated/schema'
import type { ClassroomGradesSummaryDto, SubjectStatusesResponseDto } from '../../api/types/grades'
import { ChartCard, Card, CardHeader, CardTitle, CardContent } from '../../components/ui'
import { SubjectCardsGrid } from '../grades/SubjectCardsGrid'

interface ClassroomTrendsProps {
  classroomGradesQuery: UseQueryResult<ClassroomGradesSummaryDto, Error>
  classroom: ClassroomDto
  effectiveSequenceId: string
  subjectStatusesQuery: UseQueryResult<SubjectStatusesResponseDto, Error>
}

export function ClassroomTrends({
  classroomGradesQuery,
  classroom,
  effectiveSequenceId,
  subjectStatusesQuery,
}: ClassroomTrendsProps) {
  return (
    <div className="space-y-4">
      {classroomGradesQuery.data && classroomGradesQuery.data.evolution.length > 0 && (
        <ChartCard
          title="Moyenne générale de la classe par séquence"
          subtitle={`Évolution sur ${classroom.academic_year_label}`}
          badgeLabel={
            classroomGradesQuery.data.average_is_provisional ? 'Provisoire · à valider' : undefined
          }
          type="line"
          labels={classroomGradesQuery.data.evolution.map((pt) => pt.label)}
          datasets={[
            {
              label: `Moyenne ${classroom.name} (/20)`,
              data: classroomGradesQuery.data.evolution.map((pt) => pt.average),
              color: '#0284c7',
            },
          ]}
          yMin={0}
          yMax={20}
          valueSuffix=" / 20"
          ariaLabel={`Évolution de la moyenne de ${classroom.name}`}
        />
      )}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Saisie des notes par matière</CardTitle>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              État d’avancement des saisies pour la séquence sélectionnée
            </p>
          </div>
          {effectiveSequenceId && (
            <Link
              to="/grades"
              className="text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              Toutes les notes →
            </Link>
          )}
        </CardHeader>
        <CardContent>
          {subjectStatusesQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement des cartes matières...
            </p>
          ) : (
            <SubjectCardsGrid
              items={subjectStatusesQuery.data?.results ?? []}
              sequenceId={effectiveSequenceId}
              headingLevel="h3"
              emptyDescription="Aucune matière assignable à votre profil dans cette classe."
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
