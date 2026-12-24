import type { SequenceDto } from '../../../api/generated/schema'
import type { GradeGridSaveRowResultDto } from '../../../api/types/grades'
import { formatGradeNumber } from '../../../utils/gradeCalculations'
import { getSimulationConfig, mockDb, nextMockUuid, setSimulationConfig } from '../../db'
import { getMockSchoolSettings } from '../../schoolSettings'
import type { MockSubjectRecord } from '../../seed'
import { isValidGrade } from './helpers'

interface GradeEntryContext {
  auth: { schoolId: string; user: { id: string } }
  subject: MockSubjectRecord
  sequence: SequenceDto
  enrolledIds: ReadonlySet<string>
  isLocked: boolean
  detectConflicts: boolean
  now: string
}

/** Enregistre une note et décrit ce qui s'est passé pour cet élève. */
export function saveGradeEntry(
  entry: { student?: string; value?: unknown; base_updated_at?: string | null },
  { auth, subject, sequence, enrolledIds, isLocked, detectConflicts, now }: GradeEntryContext,
): GradeGridSaveRowResultDto {
  const gradeStep = getMockSchoolSettings(auth.schoolId).grade_step
  const studentId = entry.student ?? ''
  if (!enrolledIds.has(studentId)) {
    return {
      student: studentId,
      status: 'error',
      value: typeof entry.value === 'number' ? entry.value : null,
      error: "Cet élève n'est pas inscrit dans cette classe.",
    }
  }

  const current = mockDb.grades.find(
    (g) => g.student === studentId && g.subject === subject.id && g.sequence === sequence.id,
  )
  if (detectConflicts) {
    if (current && getSimulationConfig().gradeConflict) {
      // Une seule note, comme si quelqu'un l'avait corrigée entre-temps
      setSimulationConfig({ gradeConflict: false })
      current.value = current.value >= 10 ? current.value - 2 : current.value + 2
      current.updated_at = now
    }
    const isNewer =
      (current?.updated_at ?? null) !== (entry.base_updated_at ?? null) &&
      (current?.value ?? null) !== entry.value
    if (isLocked || isNewer) {
      return {
        student: studentId,
        status: 'conflict',
        code: isLocked ? 'sequence_locked' : 'newer_value',
        value: typeof entry.value === 'number' ? entry.value : null,
        server_value: current?.value ?? null,
        server_updated_at: current?.updated_at ?? null,
      }
    }
  }

  if (entry.value === null) {
    const idx = mockDb.grades.findIndex(
      (g) =>
        g.school === auth.schoolId &&
        g.student === studentId &&
        g.subject === subject.id &&
        g.sequence === sequence.id,
    )
    if (idx !== -1) {
      mockDb.grades.splice(idx, 1)
    }
    return { student: studentId, status: 'saved', value: null, updated_at: null }
  }

  if (!isValidGrade(entry.value, gradeStep)) {
    return {
      student: studentId,
      status: 'error',
      value: typeof entry.value === 'number' ? entry.value : null,
      error: `La note doit être comprise entre 0 et 20 par pas de ${formatGradeNumber(gradeStep)}.`,
    }
  }

  const existing = mockDb.grades.find(
    (g) =>
      g.school === auth.schoolId &&
      g.student === studentId &&
      g.subject === subject.id &&
      g.sequence === sequence.id,
  )
  if (existing) {
    existing.value = entry.value
    existing.entered_by = auth.user.id
    existing.updated_at = now
  } else {
    mockDb.grades.push({
      id: nextMockUuid('e0000000'),
      school: auth.schoolId,
      student: studentId,
      subject: subject.id,
      sequence: sequence.id,
      value: entry.value,
      entered_by: auth.user.id,
      updated_at: now,
    })
  }
  mockDb.subjectsWithGrades.add(subject.id)
  mockDb.sequencesWithGrades.add(sequence.id)
  mockDb.studentsWithDependencies.add(studentId)
  return {
    student: studentId,
    status: 'saved',
    value: entry.value,
    updated_at: now,
  }
}
