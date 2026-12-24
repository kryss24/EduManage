import { useId, useState, type ChangeEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  ExcelTemplateSpec,
  ImportRowOutcome,
  ParsedImportRow,
  ValidImportRow,
} from '../../utils/excel'
import { Alert } from './Alert'
import { Badge } from './Badge'
import { Button } from './Button'
import { Modal } from './Modal'
import { ExcelImportPreview } from './ExcelImportPreview'
import { ExcelImportOutcome } from './ExcelImportOutcome'

export type { ImportRowOutcome, ParsedImportRow, ValidImportRow }

export interface ExcelImportModalProps<TPayload> {
  isOpen: boolean
  onClose: () => void
  title: string
  description?: string
  template: ExcelTemplateSpec
  parseRow: (values: Record<string, string>, rowNumber: number) => ParsedImportRow<TPayload>
  importRows: (rows: ValidImportRow<TPayload>[]) => Promise<ImportRowOutcome[]>
  onCompleted?: (createdCount: number) => void
}

function ExcelImportBody<TPayload>({
  description,
  template,
  parseRow,
  importRows,
  onCompleted,
  onClose,
}: Omit<ExcelImportModalProps<TPayload>, 'isOpen' | 'title'>) {
  const fileInputId = useId()
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [isParsing, setIsParsing] = useState(false)
  const [parsedRows, setParsedRows] = useState<ParsedImportRow<TPayload>[]>([])
  const [isImporting, setIsImporting] = useState(false)
  const [outcomes, setOutcomes] = useState<ImportRowOutcome[] | null>(null)
  const [showColumnsHelp, setShowColumnsHelp] = useState(false)

  const validRows: ValidImportRow<TPayload>[] = parsedRows.filter(
    (r): r is ValidImportRow<TPayload> => r.payload !== undefined && !r.error,
  )
  const invalidRows = parsedRows.filter((r) => Boolean(r.error))

  const handleDownloadTemplate = async () => {
    setParseError(null)
    const { downloadExcelTemplate } = await import('../../utils/excel')
    downloadExcelTemplate(template)
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setParseError(null)
    setOutcomes(null)
    setParsedRows([])
    setSelectedFileName(file.name)
    setIsParsing(true)

    try {
      const { parseSpreadsheetFile } = await import('../../utils/excel')
      const result = await parseSpreadsheetFile(file, template.columns)
      if (result.missingRequiredColumns.length > 0) {
        setParseError(
          `Colonnes obligatoires manquantes dans le fichier : ${result.missingRequiredColumns.join(', ')}. Téléchargez le modèle Excel pour obtenir la structure exacte.`,
        )
        return
      }
      const mapped = result.rows.map((row) => parseRow(row.values, row.rowNumber))
      setParsedRows(mapped)
    } catch (err) {
      setParseError(err instanceof Error ? err.message : getHumanErrorMessage(err))
    } finally {
      setIsParsing(false)
    }
  }

  const handleReset = () => {
    setSelectedFileName(null)
    setParseError(null)
    setParsedRows([])
    setOutcomes(null)
  }

  const handleImport = async () => {
    if (validRows.length === 0) return
    setIsImporting(true)
    setParseError(null)
    try {
      const results = await importRows(validRows)
      setOutcomes(results)
      const createdCount = results.filter((r) => r.status === 'created').length
      if (createdCount > 0) {
        onCompleted?.(createdCount)
      }
    } catch (err) {
      setParseError(getHumanErrorMessage(err))
    } finally {
      setIsImporting(false)
    }
  }

  const createdCount = outcomes?.filter((o) => o.status === 'created').length ?? 0
  const failedOutcomes = outcomes?.filter((o) => o.status === 'error') ?? []

  return (
    <div className="space-y-4">
      {description && <p className="text-sm text-[var(--color-text-muted)]">{description}</p>}

      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-[var(--color-text)]">
              1. Télécharger le modèle Excel adapté
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">
              Fichier préformaté avec les colonnes attendues, exemples et onglet d’instructions.
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            Télécharger le modèle Excel (.xlsx)
          </Button>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowColumnsHelp((v) => !v)}
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {showColumnsHelp ? 'Masquer le détail des colonnes' : 'Voir les colonnes attendues'}
          </button>
          {showColumnsHelp && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {template.columns.map((col) => (
                <Badge key={col.key} variant={col.required ? 'info' : 'neutral'}>
                  {col.label}
                  {col.required ? ' *' : ''}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-dashed border-[var(--color-border)] p-4 space-y-2">
        <label
          htmlFor={fileInputId}
          className="block text-sm font-semibold text-[var(--color-text)]"
        >
          2. Importer le fichier complété (.xlsx ou .csv, max 5 Mo)
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <input
            id={fileInputId}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={handleFileChange}
            disabled={isParsing || isImporting}
            className="block w-full sm:w-auto text-sm text-[var(--color-text)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[var(--color-border)] file:text-xs file:font-medium file:bg-[var(--color-surface-muted)] file:text-[var(--color-text)] hover:file:bg-[var(--color-border)]"
          />
          {selectedFileName && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleReset}
              disabled={isImporting}
            >
              Réinitialiser
            </Button>
          )}
        </div>
        {selectedFileName && (
          <p className="text-xs text-[var(--color-text-muted)]">
            Fichier sélectionné :{' '}
            <span className="font-medium text-[var(--color-text)]">{selectedFileName}</span>
          </p>
        )}
      </div>

      {isParsing && (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Analyse du fichier en cours...
        </p>
      )}

      {parseError && <Alert variant="danger">{parseError}</Alert>}

      {parsedRows.length > 0 && !outcomes && (
        <ExcelImportPreview
          validRows={validRows}
          invalidRows={invalidRows}
          parsedRows={parsedRows}
        />
      )}

      {outcomes && (
        <ExcelImportOutcome failedOutcomes={failedOutcomes} createdCount={createdCount} />
      )}

      <div className="flex justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
        <Button type="button" variant="ghost" onClick={onClose} disabled={isImporting}>
          Fermer
        </Button>
        {!outcomes && (
          <Button
            type="button"
            onClick={handleImport}
            disabled={validRows.length === 0 || isImporting || isParsing}
            isLoading={isImporting}
          >
            Importer {validRows.length > 0 ? `(${validRows.length})` : ''}
          </Button>
        )}
      </div>
    </div>
  )
}

export function ExcelImportModal<TPayload>({
  isOpen,
  onClose,
  title,
  ...rest
}: ExcelImportModalProps<TPayload>) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="xl">
      {isOpen && <ExcelImportBody onClose={onClose} {...rest} />}
    </Modal>
  )
}
