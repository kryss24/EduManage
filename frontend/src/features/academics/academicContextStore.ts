import { createContext, useContext } from 'react'
import type { AcademicYearDto, LevelDto, SequenceDto } from '../../api/generated/schema'

export interface AcademicContextValue {
  activeYear: AcademicYearDto | null
  sequences: SequenceDto[]
  currentSequence: SequenceDto | null
  levels: LevelDto[]
  isLoading: boolean
  isEnabled: boolean
  error: Error | null
  refetch: () => Promise<unknown>
}

export const AcademicContext = createContext<AcademicContextValue | null>(null)

export function useAcademicContext(): AcademicContextValue {
  const ctx = useContext(AcademicContext)
  if (!ctx) {
    throw new Error(
      'useAcademicContext doit être utilisé à l’intérieur d’un AcademicContextProvider.',
    )
  }
  return ctx
}
