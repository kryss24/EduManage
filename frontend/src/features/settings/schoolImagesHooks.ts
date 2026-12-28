import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import {
  deleteSchoolImage,
  getSchoolImages,
  uploadSchoolImage,
} from '../../api/resources/schoolSettings'
import type { SchoolImageKind } from '../../api/types/schoolSettings'
import { useAuth } from '../../auth'

export function useSchoolImagesQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.schoolImages(effectiveSchoolId),
    queryFn: getSchoolImages,
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useSchoolImageMutations(kind: SchoolImageKind) {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.schoolImages(effectiveSchoolId) })
  return {
    upload: useMutation({ mutationFn: (file: File) => uploadSchoolImage(kind, file), onSuccess }),
    remove: useMutation({ mutationFn: () => deleteSchoolImage(kind), onSuccess }),
  }
}
