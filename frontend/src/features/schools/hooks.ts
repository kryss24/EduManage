import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as schoolsApi from '../../api/resources/schools'
import type { SchoolInput } from '../../api/types/schoolsUsers'
import { useAuth } from '../../auth'

export function useSchoolsQuery(params: schoolsApi.ListSchoolsParams = {}, enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.schools.all({ ...params }),
    queryFn: () => schoolsApi.listSchools(params),
    enabled: enabled && user?.role === 'SUPER_ADMIN',
  })
}

export function useSchoolMutations() {
  const queryClient = useQueryClient()
  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: ['schools'],
    })

  return {
    createSchool: useMutation({
      mutationFn: (payload: SchoolInput) => schoolsApi.createSchool(payload),
      onSuccess: invalidate,
    }),
    updateSchool: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<SchoolInput> }) =>
        schoolsApi.updateSchool(id, payload),
      onSuccess: invalidate,
    }),
    activateSchool: useMutation({
      mutationFn: (id: string) => schoolsApi.activateSchool(id),
      onSuccess: invalidate,
    }),
    deactivateSchool: useMutation({
      mutationFn: (id: string) => schoolsApi.deactivateSchool(id),
      onSuccess: invalidate,
    }),
  }
}
