import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as gradesApi from '../../api/resources/grades'
import type {
  GradeGridSaveInput,
  GradeWorkflowPublishInput,
  GradeWorkflowReturnInput,
  GradeWorkflowTargetInput,
} from '../../api/types/grades'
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

export function useGradeWorkflowsQuery(
  params: gradesApi.ListGradeWorkflowsParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.grades.workflow(effectiveSchoolId, { ...params }),
    queryFn: () => gradesApi.listGradeWorkflows(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useGradeWorkflowDetailQuery(
  classroomId: string | undefined,
  sequenceId: string | undefined,
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.grades.workflowDetail(
      effectiveSchoolId,
      classroomId ?? '',
      sequenceId ?? '',
    ),
    queryFn: () => gradesApi.getGradeWorkflowDetail(classroomId!, sequenceId!),
    enabled: Boolean(effectiveSchoolId && classroomId && sequenceId) && enabled,
  })
}

export function useGradeWorkflowMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()

  const invalidateGrades = () => {
    void queryClient.invalidateQueries({
      queryKey: ['school', effectiveSchoolId ?? 'no-school', 'grades'],
    })
  }

  const submitWorkflow = useMutation({
    mutationFn: (payload: GradeWorkflowTargetInput) => gradesApi.submitGradeWorkflow(payload),
    onSuccess: invalidateGrades,
  })

  const validateWorkflow = useMutation({
    mutationFn: (payload: GradeWorkflowTargetInput) => gradesApi.validateGradeWorkflow(payload),
    onSuccess: invalidateGrades,
  })

  const returnWorkflow = useMutation({
    mutationFn: (payload: GradeWorkflowReturnInput) => gradesApi.returnGradeWorkflow(payload),
    onSuccess: invalidateGrades,
  })

  const publishWorkflow = useMutation({
    mutationFn: (payload: GradeWorkflowPublishInput) => gradesApi.publishGradeWorkflow(payload),
    onSuccess: invalidateGrades,
  })

  return { submitWorkflow, validateWorkflow, returnWorkflow, publishWorkflow }
}
