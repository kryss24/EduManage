import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { getPublisher, updatePublisher } from '../../api/resources/legal'
import type { PublisherValues } from '../../api/types/legal'

export const TO_COMPLETE = '[À COMPLÉTER]'

/** Sans elles, les mentions légales sont incomplètes. Les autres champs sont facultatifs. */
export const REQUIRED_PUBLISHER_KEYS: readonly (keyof PublisherValues)[] = [
  'name',
  'address',
  'city',
  'country',
  'publication_director',
  'contact_email',
  'host',
]

export const missingKeys = (values: PublisherValues) =>
  REQUIRED_PUBLISHER_KEYS.filter((key) => !values[key].trim())

export function usePublisherQuery() {
  return useQuery({ queryKey: queryKeys.publisher(), queryFn: getPublisher })
}

export function useUpdatePublisherMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updatePublisher,
    onSuccess: (publisher) => queryClient.setQueryData(queryKeys.publisher(), publisher),
  })
}
