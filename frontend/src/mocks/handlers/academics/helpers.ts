import type { ClassroomDto } from '../../../api/generated/schema'
import { mockDb } from '../../db'
import { requireFeatureAccess } from '../../helpers'

export function requireAcademicsAccess(request: Request, requiredLevel: 'L' | 'E' | 'A') {
  return requireFeatureAccess(request, 'classrooms', requiredLevel)
}

export function hydrateClassroom(c: ClassroomDto): ClassroomDto {
  const enrolledCount = mockDb.enrollments.filter((e) => e.classroom === c.id).length
  return {
    ...c,
    students_count: enrolledCount,
    subjects_count: mockDb.subjects.filter((s) => s.classroom === c.id).length,
  }
}
