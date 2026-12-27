import type { GradeWorkflowStatus } from '../../../api/types/grades'
import { mockDb } from '../../db'
import type { MockUserRecord, MockSubjectRecord, MockGradeWorkflowRecord } from '../../seed'

export function resolveCurrentSequenceForSchool(schoolId: string) {
  const activeYear = mockDb.years.find((y) => y.school === schoolId && y.is_active) ?? null
  if (!activeYear) return null
  const seqs = mockDb.sequences
    .filter((s) => s.academic_year === activeYear.id && s.school === schoolId)
    .sort((a, b) => a.number - b.number)
  const today = new Date().toISOString().slice(0, 10)
  return seqs.find((s) => s.start_date <= today && today <= s.end_date) ?? seqs.at(-1) ?? null
}

export function getTeacherRecordIdsForUser(user: MockUserRecord, schoolId: string): string[] {
  return mockDb.teachers.filter((t) => t.school === schoolId && t.user === user.id).map((t) => t.id)
}

export function canUserEditSubject(
  user: MockUserRecord,
  schoolId: string,
  subject: MockSubjectRecord,
): boolean {
  if (user.role === 'SUPER_ADMIN' || user.role === 'SCHOOL_ADMIN') {
    return true
  }
  if (user.role === 'TEACHER') {
    const teacherIds = getTeacherRecordIdsForUser(user, schoolId)
    return teacherIds.includes(subject.teacher)
  }
  return false
}

/** La personne enseigne au moins une matière de cette classe, quel que soit le poste ouvert. */
export function teachesIn(user: MockUserRecord, classroomId: string): boolean {
  return mockDb.subjects.some(
    (s) =>
      s.classroom === classroomId &&
      mockDb.teachers.some((t) => t.id === s.teacher && t.user === user.id),
  )
}

export function isValidGrade(value: unknown, step: number): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false
  if (value < 0 || value > 20) return false
  return Math.round(value * 100) % Math.round(step * 100) === 0
}

export function resolveWorkflowRecord(
  schoolId: string,
  classroomId: string,
  sequenceId: string,
): MockGradeWorkflowRecord | undefined {
  return mockDb.gradeWorkflows.find(
    (w) => w.school === schoolId && w.classroom === classroomId && w.sequence === sequenceId,
  )
}

export function getEffectiveWorkflowStatus(
  schoolId: string,
  classroomId: string,
  sequenceId: string,
  subjectId?: string,
): GradeWorkflowStatus {
  const wf = resolveWorkflowRecord(schoolId, classroomId, sequenceId)
  if (wf) return wf.status
  if (subjectId && mockDb.lockedSubjectSequences.has(`${subjectId}:${sequenceId}`)) {
    return 'PUBLISHED'
  }
  return 'OPEN'
}

export function syncClassroomSequenceLock(
  schoolId: string,
  classroomId: string,
  sequenceId: string,
  status: GradeWorkflowStatus,
) {
  const shouldLock = status !== 'OPEN'
  mockDb.subjects
    .filter((s) => s.school === schoolId && s.classroom === classroomId)
    .forEach((s) => {
      const key = `${s.id}:${sequenceId}`
      if (shouldLock) {
        mockDb.lockedSubjectSequences.add(key)
      } else {
        mockDb.lockedSubjectSequences.delete(key)
      }
    })
}

export function getOrCreateWorkflowRecord(
  schoolId: string,
  classroomId: string,
  sequenceId: string,
): MockGradeWorkflowRecord {
  const existing = resolveWorkflowRecord(schoolId, classroomId, sequenceId)
  if (existing) return existing
  const created: MockGradeWorkflowRecord = {
    classroom: classroomId,
    sequence: sequenceId,
    school: schoolId,
    status: 'OPEN',
    last_return_comment: null,
    submitted_by_name: null,
    submitted_at: null,
    validated_by_name: null,
    validated_at: null,
    published_by_name: null,
    published_at: null,
    history: [],
  }
  mockDb.gradeWorkflows.push(created)
  return created
}
