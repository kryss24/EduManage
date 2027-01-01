import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as teachersApi from '../../api/resources/teachers'
import type { TeacherCreateInput, TeacherUpdateInput } from '../../api/types/teachersSubjects'
import { useAuth } from '../../auth'

export function useTeachersQuery(params: teachersApi.ListTeachersParams = {}) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.teachers.all(effectiveSchoolId, { ...params }),
    queryFn: () => teachersApi.listTeachers(params),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useTeacherQuery(teacherId: string | undefined) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.teachers.detail(effectiveSchoolId, teacherId ?? ''),
    queryFn: () => teachersApi.getTeacher(teacherId!),
    enabled: Boolean(effectiveSchoolId && teacherId),
  })
}

export function useTeacherMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  const scope = effectiveSchoolId ?? 'no-school'

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'teachers'] }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'academics', 'classrooms'] }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'subjects'] }),
    ])
  }

  return {
    createTeacher: useMutation({
      mutationFn: (payload: TeacherCreateInput) => teachersApi.createTeacher(payload),
      onSuccess: invalidateAll,
    }),
    updateTeacher: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: TeacherUpdateInput }) =>
        teachersApi.updateTeacher(id, payload),
      onSuccess: invalidateAll,
    }),
    deleteTeacher: useMutation({
      mutationFn: (id: string) => teachersApi.deleteTeacher(id),
      onSuccess: invalidateAll,
    }),
  }
}

export function useClassroomTeachersQuery(classroomId: string | undefined) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.academics.classroomTeachers(effectiveSchoolId, classroomId ?? ''),
    queryFn: () => teachersApi.getClassroomTeachers(classroomId!),
    enabled: Boolean(effectiveSchoolId && classroomId),
  })
}

export function useClassroomTeacherMutations(classroomId: string) {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  const scope = effectiveSchoolId ?? 'no-school'

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.academics.classroomTeachers(effectiveSchoolId, classroomId),
      }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'teachers'] }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'subjects'] }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'students'] }),
      // Un poste pourvu retrouve ses matières et ses cours
      queryClient.invalidateQueries({ queryKey: queryKeys.yearPlans(effectiveSchoolId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.timetable(effectiveSchoolId) }),
    ])
  }

  return {
    assignTeacher: useMutation({
      mutationFn: (teacherId: string) => teachersApi.assignClassroomTeacher(classroomId, teacherId),
      onSuccess: invalidateAll,
    }),
    unassignTeacher: useMutation({
      mutationFn: (assignmentId: string) =>
        teachersApi.unassignClassroomTeacher(classroomId, assignmentId),
      onSuccess: invalidateAll,
    }),
  }
}
