import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as subjectsApi from '../../api/resources/subjects'
import type { BulkSubjectsInput, SubjectInput } from '../../api/types/teachersSubjects'
import { useAuth } from '../../auth'

export function useSubjectsQuery(
  params: subjectsApi.ListSubjectsParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.subjects.all(effectiveSchoolId, { ...params }),
    queryFn: () => subjectsApi.listSubjects(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useAllSubjectsQuery(
  params: Omit<subjectsApi.ListSubjectsParams, 'page' | 'page_size'> = {},
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.subjects.all(effectiveSchoolId, { ...params, scope: 'all-pages' }),
    queryFn: () => subjectsApi.listAllSubjects(params),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useSubjectMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  const scope = effectiveSchoolId ?? 'no-school'

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'subjects'] }),
      queryClient.invalidateQueries({ queryKey: ['school', scope, 'teachers'] }),
    ])
  }

  return {
    createSubject: useMutation({
      mutationFn: (payload: SubjectInput) => subjectsApi.createSubject(payload),
      onSuccess: invalidateAll,
    }),
    updateSubject: useMutation({
      mutationFn: ({
        id,
        payload,
      }: {
        id: string
        payload: Partial<Pick<SubjectInput, 'name' | 'coefficient' | 'teacher'>>
      }) => subjectsApi.updateSubject(id, payload),
      onSuccess: invalidateAll,
    }),
    deleteSubject: useMutation({
      mutationFn: (id: string) => subjectsApi.deleteSubject(id),
      onSuccess: invalidateAll,
    }),
    bulkCreateSubjects: useMutation({
      mutationFn: (payload: BulkSubjectsInput) => subjectsApi.bulkCreateSubjects(payload),
      onSuccess: invalidateAll,
    }),
  }
}
