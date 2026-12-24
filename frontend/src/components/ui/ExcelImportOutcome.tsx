import type { ImportRowOutcome } from '../../utils/excel'
import { Alert } from './Alert'

interface ExcelImportOutcomeProps {
  failedOutcomes: ImportRowOutcome[]
  createdCount: number
}

export function ExcelImportOutcome({ failedOutcomes, createdCount }: ExcelImportOutcomeProps) {
  return (
    <div className="space-y-3" role="status">
      <Alert
        variant={failedOutcomes.length === 0 ? 'success' : createdCount > 0 ? 'info' : 'danger'}
      >
        {createdCount} élément{createdCount > 1 ? 's importés' : ' importé'} avec succès
        {failedOutcomes.length > 0
          ? `, ${failedOutcomes.length} erreur${failedOutcomes.length > 1 ? 's' : ''} détectée${failedOutcomes.length > 1 ? 's' : ''}.`
          : '.'}
      </Alert>
      {failedOutcomes.length > 0 && (
        <div className="max-h-44 overflow-auto border border-[var(--color-border)] rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
              <tr>
                <th className="py-2 px-3">Ligne</th>
                <th className="py-2 px-3">Élément</th>
                <th className="py-2 px-3">Erreur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {failedOutcomes.map((item) => (
                <tr key={item.rowNumber}>
                  <td className="py-2 px-3 font-mono">#{item.rowNumber}</td>
                  <td className="py-2 px-3">{item.summary}</td>
                  <td className="py-2 px-3 text-red-700">{item.message ?? 'Échec'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
