import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { createLicence, deleteLicence, getLicences, updateLicence } from '../../api/resources/licences'
import type { LicenceDto, LicenceInput } from '../../api/types/licences'

const KEY = queryKeys.licences()
const UPDATE = ['licences', 'update']

export function useLicencesQuery() {
  return useQuery({ queryKey: KEY, queryFn: getLicences })
}

/** Le dépôt se voit tout de suite ; un refus du serveur remet la page dans son vrai état. */
export function useUpdateLicenceMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: UPDATE,
    // Un envoi à la fois : deux dépôts rapides ne s'écrasent pas
    scope: { id: 'licences' },
    mutationFn: ({ id, ...payload }: LicenceInput & { id: string }) => updateLicence(id, payload),
    onMutate: async ({ id, ...payload }) => {
      await queryClient.cancelQueries({ queryKey: KEY })
      queryClient.setQueryData<LicenceDto[]>(KEY, (current) =>
        current?.map((licence) => (licence.id === id ? { ...licence, ...payload } : licence)),
      )
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: UPDATE }) === 1) {
        return queryClient.invalidateQueries({ queryKey: KEY })
      }
    },
  })
}

export function useCreateLicenceMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createLicence,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteLicenceMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteLicence,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
