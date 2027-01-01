import { useId, useState, type ChangeEvent } from 'react'
import type { ExcelTemplateSpec } from '../../utils/excel'
import { Badge } from './Badge'
import { Button } from './Button'

interface ExcelImportStepsProps {
  template: ExcelTemplateSpec
  selectedFileName: string | null
  isParsing: boolean
  isImporting: boolean
  onDownloadTemplate: () => void
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
  onReset: () => void
}

/** Modèle à télécharger, puis fichier à choisir. */
export function ExcelImportSteps({
  template,
  selectedFileName,
  isParsing,
  isImporting,
  onDownloadTemplate,
  onFileChange,
  onReset,
}: ExcelImportStepsProps) {
  const fileInputId = useId()
  const [showColumnsHelp, setShowColumnsHelp] = useState(false)

  return (
    <>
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
          <Button type="button" variant="secondary" size="sm" onClick={onDownloadTemplate}>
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
            onChange={onFileChange}
            disabled={isParsing || isImporting}
            className="block w-full sm:w-auto text-sm text-[var(--color-text)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[var(--color-border)] file:text-xs file:font-medium file:bg-[var(--color-surface-muted)] file:text-[var(--color-text)] hover:file:bg-[var(--color-border)]"
          />
          {selectedFileName && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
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
    </>
  )
}
