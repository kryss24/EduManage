import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as gradesApi from '../../api/resources/grades'
import type { GradeGridSaveInput } from '../../api/types/grades'
import { useAuth } from '../../auth'

export function useSubjectStatusesQuery(
  params: gradesApi.ListSubjectStatusesParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.grades.statuses(effectiveSchoolId, { ...params }),
    queryFn: () => gradesApi.listSubjectGradeStatuses(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useGradeGridQuery(subjectId: string | undefined, sequenceId: string | undefined) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.grades.grid(effectiveSchoolId, subjectId ?? '', sequenceId ?? ''),
    queryFn: () => gradesApi.getGradeGrid(subjectId!, sequenceId!),
    enabled: Boolean(effectiveSchoolId && subjectId && sequenceId),
  })
}

export function useSaveGradeGridMutation() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()

  return useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: GradeGridSaveInput
      idempotencyKey: string
    }) => gradesApi.saveGradeGrid(payload, idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['school', effectiveSchoolId ?? 'no-school', 'grades'],
      })
    },
  })
}

export function useGradeRecordsQuery(
  params: gradesApi.ListGradeRecordsParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.grades.records(effectiveSchoolId, { ...params }),
    queryFn: () => gradesApi.listGradeRecords(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useStudentGradesQuery(
  studentId: string | undefined,
  params: gradesApi.GetStudentGradesParams = {},
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.grades.student(effectiveSchoolId, studentId ?? '', { ...params }),
    queryFn: () => gradesApi.getStudentGrades(studentId!, params),
    enabled: Boolean(effectiveSchoolId && studentId),
  })
}

export function useClassroomGradesSummaryQuery(
  classroomId: string | undefined,
  sequenceId?: string,
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.grades.classroomSummary(effectiveSchoolId, classroomId ?? '', sequenceId),
    queryFn: () => gradesApi.getClassroomGradesSummary(classroomId!, sequenceId),
    enabled: Boolean(effectiveSchoolId && classroomId) && enabled,
  })
}
