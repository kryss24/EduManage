import { useMemo } from 'react'
import type { GradeGridRowDto, GradeGridDto } from '../../api/types/grades'
import {
  computeProvisionalSubjectAverage,
  classifyEntryStatus,
} from '../../utils/gradeCalculations'
import type { GridDraftEntry } from './entryAdapter'

interface GradeEntrySummaryParams {
  drafts: { [x: string]: GridDraftEntry }
  search: string
  rows: GradeGridRowDto[]
  grid: GradeGridDto | undefined
}

/** Lignes visibles et statistiques en direct de la grille. */
export function useGradeEntrySummary({ drafts, search, rows, grid }: GradeEntrySummaryParams) {
  const dirtyCount = useMemo(() => Object.values(drafts).filter((d) => d.dirty).length, [drafts])
  const hasUnsavedChanges = dirtyCount > 0

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        `${r.last_name} ${r.first_name}`.toLowerCase().includes(q) ||
        `${r.first_name} ${r.last_name}`.toLowerCase().includes(q) ||
        r.matricule.toLowerCase().includes(q),
    )
  }, [rows, search])

  const liveStats = useMemo(() => {
    const allValues = rows.map((row) => {
      const d = drafts[row.student]
      return d ? (d.clientError ? null : d.value) : row.value
    })
    const gradedCount = allValues.filter((v) => v !== null).length
    const totalCount = rows.length
    const clientAverage = computeProvisionalSubjectAverage(allValues)
    const effectiveAverage = hasUnsavedChanges
      ? clientAverage
      : (grid?.class_average ?? clientAverage)
    return {
      gradedCount,
      totalCount,
      entryStatus: classifyEntryStatus(gradedCount, totalCount),
      provisionalAverage: effectiveAverage,
    }
  }, [rows, drafts, hasUnsavedChanges, grid?.class_average])

  return { dirtyCount, hasUnsavedChanges, visibleRows, liveStats }
}
