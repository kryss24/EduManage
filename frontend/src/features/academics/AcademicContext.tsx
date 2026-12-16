import { useQuery } from '@tanstack/react-query'
import { useMemo, type ReactNode } from 'react'
import type { AcademicContextDto } from '../../api/generated/schema'
import { queryKeys } from '../../api/queryKeys'
import { getAcademicContext } from '../../api/resources/academics'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  AcademicContext,
  type AcademicContextValue,
} from './academicContextStore'

export function AcademicContextProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user, permissions, effectiveSchoolId } = useAuth()

  const canReadAcademics =
    isAuthenticated &&
    hasFeatureAccess(permissions, 'classrooms', 'L') &&
    (user?.role !== 'SUPER_ADMIN' || Boolean(effectiveSchoolId))

  const query = useQuery<AcademicContextDto, Error>({
    queryKey: queryKeys.academics.context(effectiveSchoolId),
    queryFn: getAcademicContext,
    enabled: canReadAcademics,
    staleTime: 60_000,
  })

  const value = useMemo<AcademicContextValue>(
    () => ({
      activeYear: query.data?.active_year ?? null,
      sequences: query.data?.sequences ?? [],
      currentSequence: query.data?.current_sequence ?? null,
      levels: query.data?.levels ?? [],
      isLoading: query.isLoading,
      isEnabled: canReadAcademics,
      error: query.error ?? null,
      refetch: query.refetch,
    }),
    [query.data, query.isLoading, query.error, query.refetch, canReadAcademics],
  )

  return <AcademicContext.Provider value={value}>{children}</AcademicContext.Provider>
}
