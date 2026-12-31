import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { getFinding, listFindings } from '../../api/resources/checks'
import type { FindingFilters } from '../../api/types/checks'
import { useAuth } from '../../auth'

/** Sous la clé des présences : corriger un appel relit aussi les constats. */
const useKey = () => [...queryKeys.attendance(useAuth().effectiveSchoolId), 'checks']

export function useFindingsQuery(filters: FindingFilters) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'list', filters],
    queryFn: () => listFindings(filters),
    placeholderData: keepPreviousData,
  })
}

export function useFindingQuery(id: string) {
  const key = useKey()
  return useQuery({ queryKey: [...key, 'detail', id], queryFn: () => getFinding(id) })
}
