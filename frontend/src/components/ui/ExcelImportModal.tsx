import { useState, type ChangeEvent, type ReactNode } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  ExcelTemplateSpec,
  ImportRowOutcome,
  ParsedImportRow,
  ValidImportRow,
} from '../../utils/excel'
import { Alert } from './Alert'
import { Button } from './Button'
import { Modal } from './Modal'
import { ExcelImportSteps } from './ExcelImportSteps'
import { ExcelImportPreview } from './ExcelImportPreview'
import { ExcelImportOutcome } from './ExcelImportOutcome'

export type { ImportRowOutcome, ParsedImportRow, ValidImportRow }

export interface ExcelImportModalProps<TPayload, TCreated = unknown> {
  isOpen: boolean
  onClose: () => void
  title: string
  description?: string
  template: ExcelTemplateSpec
  parseRow: (values: Record<string, string>, rowNumber: number) => ParsedImportRow<TPayload>
  importRows: (rows: ValidImportRow<TPayload>[]) => Promise<ImportRowOutcome<TCreated>[]>
  onCompleted?: (createdCount: number) => void
  /** Suite proposée une fois l'import fini, avec ses propres boutons ; `null` : aucune. */
  renderFollowUp?: (created: TCreated[]) => ReactNode
}

function ExcelImportBody<TPayload, TCreated>({
  description,
  template,
  parseRow,
  importRows,
  onCompleted,
  renderFollowUp,
  onClose,
}: Omit<ExcelImportModalProps<TPayload, TCreated>, 'isOpen' | 'title'>) {
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [isParsing, setIsParsing] = useState(false)
  const [parsedRows, setParsedRows] = useState<ParsedImportRow<TPayload>[]>([])
  const [isImporting, setIsImporting] = useState(false)
  const [outcomes, setOutcomes] = useState<ImportRowOutcome<TCreated>[] | null>(null)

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
  const created = outcomes?.flatMap((o) => (o.created === undefined ? [] : [o.created])) ?? []
  const followUp = created.length > 0 ? renderFollowUp?.(created) : null

  return (
    <div className="space-y-4">
      {description && !followUp && (
        <p className="text-sm text-[var(--color-text-muted)]">{description}</p>
      )}

      {!followUp && (
        <ExcelImportSteps
          template={template}
          selectedFileName={selectedFileName}
          isParsing={isParsing}
          isImporting={isImporting}
          onDownloadTemplate={handleDownloadTemplate}
          onFileChange={handleFileChange}
          onReset={handleReset}
        />
      )}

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

      {followUp ?? (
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
      )}
    </div>
  )
}

export function ExcelImportModal<TPayload, TCreated = unknown>({
  isOpen,
  onClose,
  title,
  ...rest
}: ExcelImportModalProps<TPayload, TCreated>) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="xl">
      {isOpen && <ExcelImportBody onClose={onClose} {...rest} />}
    </Modal>
  )
}
