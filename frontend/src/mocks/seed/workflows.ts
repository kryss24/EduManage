import type { ClassroomDto, SequenceDto } from '../../api/generated/schema'
import type { GradeWorkflowHistoryAction, GradeWorkflowStatus } from '../../api/types/grades'
import { deterministicUuid, SCHOOL_A_ID } from './constants'
import type { MockGradeWorkflowRecord, MockSubjectRecord, MockUserRecord } from './types'

interface SeedWorkflowsParams {
  subjects: MockSubjectRecord[]
  users: MockUserRecord[]
  schoolAClassrooms: ClassroomDto[]
  completedSeqsA: SequenceDto[]
}

/** Validation des notes par classe et par séquence. */
export function seedWorkflows({
  subjects,
  users,
  schoolAClassrooms,
  completedSeqsA,
}: SeedWorkflowsParams) {
  // ---- Workflow initial des notes (F4) ----
  const gradeWorkflows: MockGradeWorkflowRecord[] = []
  const lockedSubjectSequences = new Set<string>()
  const lockClassroomSequence = (classroomId: string, sequenceId: string) => {
    subjects
      .filter((s) => s.classroom === classroomId)
      .forEach((s) => lockedSubjectSequences.add(`${s.id}:${sequenceId}`))
  }

  const adminNameA = `${users[1]!.first_name} ${users[1]!.last_name}`.trim()
  const wfTeacherNameA = `${users[2]!.first_name} ${users[2]!.last_name}`.trim()

  // Séquences 1 à 4 publiées partout ; la 5 est publiée en CP1 et à divers stades ailleurs
  const SEQ5_STATUS: Record<string, 'OPEN' | 'RETURNED' | 'SUBMITTED' | 'VALIDATED'> = {
    CP2: 'OPEN',
    CE1: 'SUBMITTED',
    CE2: 'RETURNED',
    CM1: 'VALIDATED',
  }
  let wfHistorySeq = 1
  for (const classroom of schoolAClassrooms) {
    for (const seq of completedSeqsA) {
      const stage = (seq.number === 5 && SEQ5_STATUS[classroom.name]) || 'PUBLISHED'
      if (stage === 'OPEN') continue

      const validated = stage === 'VALIDATED' || stage === 'PUBLISHED'
      const published = stage === 'PUBLISHED'
      const returned = stage === 'RETURNED'
      const teacherName = ['CP1', 'CP2'].includes(classroom.name)
        ? wfTeacherNameA
        : `Équipe ${classroom.name}`
      const dayAfterEnd = (days: number, time: string) => {
        const day = new Date(`${seq.end_date}T00:00:00Z`)
        day.setUTCDate(day.getUTCDate() + days)
        return `${day.toISOString().slice(0, 10)}T${time}Z`
      }
      const submittedAt = dayAfterEnd(1, '10:00:00')
      const reviewedAt = dayAfterEnd(2, '09:00:00')
      const publishedAt = dayAfterEnd(3, '08:30:00')
      const returnComment = 'Vérifier les notes de Français avant nouvelle soumission.'
      const step = (
        action: GradeWorkflowHistoryAction,
        from_status: GradeWorkflowStatus,
        to_status: GradeWorkflowStatus,
        actor_name: string,
        created_at: string,
        comment: string | null = null,
      ) => ({
        id: deterministicUuid('a1000000', wfHistorySeq++),
        action,
        from_status,
        to_status,
        actor_name,
        comment,
        created_at,
      })

      if (!returned) lockClassroomSequence(classroom.id, seq.id)
      gradeWorkflows.push({
        classroom: classroom.id,
        sequence: seq.id,
        school: SCHOOL_A_ID,
        status: stage === 'RETURNED' ? 'OPEN' : stage,
        last_return_comment: returned ? returnComment : null,
        submitted_by_name: teacherName,
        submitted_at: submittedAt,
        validated_by_name: validated ? adminNameA : null,
        validated_at: validated ? reviewedAt : null,
        published_by_name: published ? adminNameA : null,
        published_at: published ? publishedAt : null,
        history: [
          step('SUBMITTED', 'OPEN', 'SUBMITTED', teacherName, submittedAt),
          ...(returned
            ? [step('RETURNED', 'SUBMITTED', 'OPEN', adminNameA, reviewedAt, returnComment)]
            : []),
          ...(validated
            ? [step('VALIDATED', 'SUBMITTED', 'VALIDATED', adminNameA, reviewedAt)]
            : []),
          ...(published
            ? [
                step(
                  'PUBLISHED',
                  'VALIDATED',
                  'PUBLISHED',
                  adminNameA,
                  publishedAt,
                  `Publication officielle des résultats de Séquence ${seq.number}`,
                ),
              ]
            : []),
        ],
      })
    }
  }

  return { gradeWorkflows, lockedSubjectSequences }
}
