import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as studentsApi from '../../api/resources/students'
import type {
  AttachGuardianInput,
  GuardianInput,
  StudentCreateInput,
  StudentUpdateInput,
} from '../../api/types/students'
import { useAuth } from '../../auth'

export function useStudentsQuery(params: studentsApi.ListStudentsParams = {}) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.students.all(effectiveSchoolId, { ...params }),
    queryFn: () => studentsApi.listStudents(params),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useStudentQuery(studentId: string | undefined) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.students.detail(effectiveSchoolId, studentId ?? ''),
    queryFn: () => studentsApi.getStudent(studentId!),
    enabled: Boolean(effectiveSchoolId && studentId),
  })
}

export function useGuardiansQuery(
  params: studentsApi.ListGuardiansParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.students.guardians(effectiveSchoolId, { ...params }),
    queryFn: () => studentsApi.listGuardians(params),
    enabled: Boolean(effectiveSchoolId && enabled),
  })
}

export function useStudentMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  const scope = effectiveSchoolId ?? 'no-school'

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'students'] }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'guardians'] }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'academics', 'classrooms'] }),
    ])
  }

  return {
    createStudent: useMutation({
      mutationFn: (payload: StudentCreateInput) => studentsApi.createStudent(payload),
      onSuccess: invalidateAll,
    }),
    updateStudent: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: StudentUpdateInput }) =>
        studentsApi.updateStudent(id, payload),
      onSuccess: invalidateAll,
    }),
    updateGuardian: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Omit<GuardianInput, 'relationship'> }) =>
        studentsApi.updateGuardian(id, payload),
      onSuccess: invalidateAll,
    }),
    deleteStudent: useMutation({
      mutationFn: (id: string) => studentsApi.deleteStudent(id),
      onSuccess: invalidateAll,
    }),
    uploadPhoto: useMutation({
      mutationFn: ({ id, file }: { id: string; file: File }) =>
        studentsApi.uploadStudentPhoto(id, file),
      onSuccess: invalidateAll,
    }),
    deletePhoto: useMutation({
      mutationFn: (id: string) => studentsApi.deleteStudentPhoto(id),
      onSuccess: invalidateAll,
    }),
    attachGuardian: useMutation({
      mutationFn: ({
        studentId,
        payload,
      }: {
        studentId: string
        payload: AttachGuardianInput
      }) => studentsApi.attachStudentGuardian(studentId, payload),
      onSuccess: invalidateAll,
    }),
    detachGuardian: useMutation({
      mutationFn: ({
        studentId,
        guardianId,
      }: {
        studentId: string
        guardianId: string
      }) => studentsApi.detachStudentGuardian(studentId, guardianId),
      onSuccess: invalidateAll,
    }),
  }
}
