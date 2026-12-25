import type { ValidImportRow, ParsedImportRow } from '../../utils/excel'
import { Badge } from './Badge'

interface ExcelImportPreviewProps<TPayload> {
  validRows: ValidImportRow<TPayload>[]
  invalidRows: ParsedImportRow<TPayload>[]
  parsedRows: ParsedImportRow<TPayload>[]
}

export function ExcelImportPreview<TPayload>({
  validRows,
  invalidRows,
  parsedRows,
}: ExcelImportPreviewProps<TPayload>) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="success">
          {validRows.length} ligne{validRows.length > 1 ? 's valides' : ' valide'}
        </Badge>
        {invalidRows.length > 0 && (
          <Badge variant="danger">
            {invalidRows.length} ligne{invalidRows.length > 1 ? 's en erreur' : ' en erreur'}
          </Badge>
        )}
      </div>

      <div className="max-h-56 overflow-auto border border-[var(--color-border)] rounded-lg">
        <table className="w-full text-xs text-left">
          <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)] border-b border-[var(--color-border)] sticky top-0">
            <tr>
              <th className="py-2 px-3">Ligne</th>
              <th className="py-2 px-3">Donnée</th>
              <th className="py-2 px-3">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {parsedRows.slice(0, 50).map((row) => (
              <tr key={row.rowNumber}>
                <td className="py-2 px-3 font-mono text-[var(--color-text-muted)]">
                  #{row.rowNumber}
                </td>
                <td className="py-2 px-3 text-[var(--color-text)]">{row.summary}</td>
                <td className="py-2 px-3">
                  {row.error ? (
                    <span className="text-red-700 font-medium">{row.error}</span>
                  ) : (
                    <Badge variant="success">Prêt</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {parsedRows.length > 50 && (
        <p className="text-xs text-[var(--color-text-muted)]">
          Aperçu limité aux 50 premières lignes ({parsedRows.length} détectées au total).
        </p>
      )}
    </div>
  )
}
