import type { SequenceDto } from '../../api/generated/schema'
import type { EntryStatus, GradeGridDto } from '../../api/types/grades'
import { Card, CardContent, Badge } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { GradeStatusBadge } from './GradeStatusBadge'

interface GradeEntryFiguresProps {
  liveStats: {
    gradedCount: number
    totalCount: number
    entryStatus: EntryStatus
    provisionalAverage: number | null
  }
  grid: GradeGridDto
  effectiveSequenceId: string
  requestSequenceChange: (nextSequenceId: string) => void
  sequences: SequenceDto[]
  currentSequence: SequenceDto | null
}

export function GradeEntryFigures({
  liveStats,
  grid,
  effectiveSequenceId,
  requestSequenceChange,
  sequences,
  currentSequence,
}: GradeEntryFiguresProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card>
        <CardContent className="p-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-[var(--color-text-muted)]">Avancement</p>
            <p className="text-lg font-bold text-[var(--color-text)] mt-0.5">
              {liveStats.gradedCount} / {liveStats.totalCount} notes saisies
            </p>
          </div>
          <GradeStatusBadge status={liveStats.entryStatus} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--color-text-muted)]">Moyenne de la matière</p>
            <Badge variant="warning">Provisoire · à valider</Badge>
          </div>
          <p className="text-lg font-bold text-[var(--color-text)] mt-0.5">
            {liveStats.provisionalAverage !== null
              ? `${formatGradeNumber(liveStats.provisionalAverage)} / 20`
              : 'Aucune note'}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <label
            htmlFor="grid-sequence-select"
            className="block text-xs font-medium text-[var(--color-text-muted)] mb-1"
          >
            Séquence
            {grid.sequence.academic_year_label && ` (${grid.sequence.academic_year_label})`}
          </label>
          <select
            id="grid-sequence-select"
            value={effectiveSequenceId}
            onChange={(e) => requestSequenceChange(e.target.value)}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            {!sequences.some((seq) => seq.id === grid.sequence.id) && (
              <option value={grid.sequence.id}>Séquence {grid.sequence.number}</option>
            )}
            {sequences.map((seq) => (
              <option key={seq.id} value={seq.id}>
                Séquence {seq.number} (Trim. {seq.trimester})
                {currentSequence?.id === seq.id ? ' — en cours' : ''}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>
    </div>
  )
}
