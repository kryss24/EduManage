import type { KeyboardEvent } from 'react'
import type { GradeGridRowDto, GradeGridDto } from '../../api/types/grades'
import { Badge, Button } from '../../components/ui'

interface GradeEntryRowProps {
  row: GradeGridRowDto
  rowError: string | undefined
  registerInput: (studentId: string, input: HTMLInputElement | null) => void
  errorId: string
  rawText: string
  grid: GradeGridDto
  handleGradeChange: (studentId: string, nextRawText: string, serverValue: number | null) => void
  handleInputKeyDown: (event: KeyboardEvent<HTMLInputElement>, visibleIdx: number) => void
  visibleIdx: number
}

export function GradeEntryRow({
  row,
  rowError,
  registerInput,
  errorId,
  rawText,
  grid,
  handleGradeChange,
  handleInputKeyDown,
  visibleIdx,
}: GradeEntryRowProps) {
  return (
    <tr className={rowError ? 'bg-red-50/60' : undefined}>
      <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--color-text)]">
        <div>
          {row.last_name} {row.first_name}
        </div>
        <div className="text-xs font-normal text-[var(--color-text-muted)]">{row.matricule}</div>
      </th>
      <td className="py-2.5 pr-3 align-top">
        <input
          ref={(el) => registerInput(row.student, el)}
          type="text"
          inputMode="decimal"
          aria-label={`Note de ${row.last_name} ${row.first_name}`}
          aria-invalid={rowError ? 'true' : undefined}
          aria-describedby={rowError ? errorId : undefined}
          value={rawText}
          disabled={!grid.can_edit}
          placeholder="Ex. 14,5"
          onChange={(e) => handleGradeChange(row.student, e.target.value, row.value)}
          onKeyDown={(e) => handleInputKeyDown(e, visibleIdx)}
          className={`w-32 border rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)] ${
            rowError
              ? 'border-[var(--color-danger)] focus:outline-none focus:ring-2 focus:ring-[var(--color-danger)]'
              : 'border-[var(--color-border)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
          }`}
        />
        {rowError && (
          <p id={errorId} role="alert" className="text-xs text-[var(--color-danger)] mt-1">
            {rowError}
          </p>
        )}
      </td>
      <td className="py-2.5 pr-3 text-center">
        <Badge variant="info">{grid.subject.coefficient}</Badge>
      </td>
      <td className="py-2.5 text-right">
        {grid.can_edit && rawText !== '' && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            tabIndex={-1}
            onClick={() => handleGradeChange(row.student, '', row.value)}
            aria-label={`Effacer la note de ${row.last_name} ${row.first_name}`}
          >
            Effacer
          </Button>
        )}
      </td>
    </tr>
  )
}
