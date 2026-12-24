import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { StudentDetailDto } from '../../api/types/students'
import { Card, CardHeader, CardTitle, Button, CardContent, Badge } from '../../components/ui'
import { RELATIONSHIP_LABELS } from '../../utils/formatters'
import type { GuardianForm } from './useGuardianForm'

interface StudentGuardiansCardProps {
  canWrite: boolean
  setGuardianError: Dispatch<SetStateAction<string | null>>
  guardianForm: GuardianForm
  student: StudentDetailDto
  detachGuardian: UseMutationResult<void, Error, { studentId: string; guardianId: string }, unknown>
  handleDetachGuardian: (guardianId: string) => Promise<void>
}

export function StudentGuardiansCard({
  canWrite,
  setGuardianError,
  guardianForm,
  student,
  detachGuardian,
  handleDetachGuardian,
}: StudentGuardiansCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Parents / Tuteurs</CardTitle>
        {canWrite && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setGuardianError(null)
              guardianForm.setAttachOpen(true)
            }}
          >
            Rattacher un tuteur
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {student.guardians.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">Aucun tuteur rattaché.</p>
        ) : (
          student.guardians.map((g) => (
            <div
              key={g.guardian_id}
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]"
            >
              <div className="text-sm">
                <div className="font-semibold text-[var(--color-text)]">
                  {g.first_name} {g.last_name}{' '}
                  <Badge variant="neutral" className="ml-1">
                    {RELATIONSHIP_LABELS[g.relationship] ?? 'Tuteur'}
                  </Badge>
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  Tél. : {g.phone}
                  {g.email ? ` · ${g.email}` : ''}
                </div>
              </div>
              {canWrite && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={detachGuardian.isPending}
                  onClick={() => void handleDetachGuardian(g.guardian_id)}
                >
                  Détacher
                </Button>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
