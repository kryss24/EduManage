import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as noticesApi from '../../api/resources/schoolNotices'
import type { SchoolNoticeDto, SchoolNoticeInput } from '../../api/types/schoolNotices'
import { useAuth } from '../../auth/AuthContext'

/** `childSchoolId` : école de l'enfant affiché, pour un parent qui en a plusieurs. */
export function useSchoolNoticesQuery(
  childSchoolId?: string,
  params: noticesApi.ListSchoolNoticesParams = {},
) {
  const { effectiveSchoolId: ownSchoolId } = useAuth()
  const effectiveSchoolId = childSchoolId ?? ownSchoolId
  return useQuery({
    queryKey: [...queryKeys.schoolNotices(effectiveSchoolId), { ...params }],
    queryFn: () => noticesApi.listSchoolNotices(childSchoolId, params),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useSchoolNoticeMutations() {
  const { effectiveSchoolId } = useAuth()
  const queryClient = useQueryClient()
  // Même après un échec : le mot a pu être modifié ou traité par quelqu'un d'autre
  const onSettled = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.schoolNotices(effectiveSchoolId) })
  return {
    saveNotice: useMutation({
      mutationFn: ({ id, payload }: { id: string | null; payload: SchoolNoticeInput }) =>
        id ? noticesApi.updateSchoolNotice(id, payload) : noticesApi.createSchoolNotice(payload),
      onSettled,
    }),
    publishNotice: useMutation({
      mutationFn: (notice: SchoolNoticeDto) =>
        noticesApi.publishSchoolNotice(notice.id, notice.updated_at),
      onSettled,
    }),
    rejectNotice: useMutation({
      mutationFn: ({ notice, reason }: { notice: SchoolNoticeDto; reason: string }) =>
        noticesApi.rejectSchoolNotice(notice.id, notice.updated_at, reason),
      onSettled,
    }),
    deleteNotice: useMutation({ mutationFn: noticesApi.deleteSchoolNotice, onSettled }),
  }
}
