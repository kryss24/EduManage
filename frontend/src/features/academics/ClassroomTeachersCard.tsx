import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { ClassroomTeachersResponse } from '../../api/types/teachersSubjects'
import { Card, CardHeader, CardTitle, Badge, Button, CardContent } from '../../components/ui'

interface ClassroomTeachersCardProps {
  slotData: ClassroomTeachersResponse | undefined
  canAdminClass: boolean
  setAssignError: Dispatch<SetStateAction<string | null>>
  setAssignModalOpen: Dispatch<SetStateAction<boolean>>
  teachersSlotQuery: UseQueryResult<ClassroomTeachersResponse, Error>
  unassignTeacher: UseMutationResult<void, Error, string, unknown>
  handleUnassign: (assignmentId: string) => Promise<void>
}

export function ClassroomTeachersCard({
  slotData,
  canAdminClass,
  setAssignError,
  setAssignModalOpen,
  teachersSlotQuery,
  unassignTeacher,
  handleUnassign,
}: ClassroomTeachersCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CardTitle>Enseignants</CardTitle>
          {slotData && (
            <Badge variant={slotData.is_complete ? 'success' : 'warning'}>
              {slotData.is_complete ? 'Complet (FR + EN)' : 'Incomplet'}
            </Badge>
          )}
        </div>
        {canAdminClass && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setAssignError(null)
              setAssignModalOpen(true)
            }}
          >
            Affecter un enseignant
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {teachersSlotQuery.isLoading ? (
          <p className="text-[var(--color-text-muted)]">Chargement des affectations...</p>
        ) : (
          <>
            {[
              { label: 'Section Français (FR)', item: slotData?.fr_teacher ?? null },
              { label: 'Section Anglais (EN)', item: slotData?.en_teacher ?? null },
            ].map(({ label, item }) => (
              <div
                key={label}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]"
              >
                <div>
                  <p className="text-xs font-medium text-[var(--color-text-muted)]">{label}</p>
                  {item ? (
                    <Link
                      to={`/teachers/${item.teacher_id}`}
                      className="font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                    >
                      {item.first_name} {item.last_name}
                    </Link>
                  ) : (
                    <p className="text-xs text-[var(--color-warning)] mt-0.5">
                      Aucun titulaire affecté
                    </p>
                  )}
                </div>
                {item && canAdminClass && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={unassignTeacher.isPending}
                    onClick={() => void handleUnassign(item.assignment_id)}
                  >
                    Retirer
                  </Button>
                )}
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  )
}
