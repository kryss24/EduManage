import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ApiError } from '../../api/client'
import { LEVELS_EXCEL_TEMPLATE, parseLevelImportRow } from '../../features/settings/excelTemplates'
import { buildXlsxBytes, runBatchImport } from '../../utils/excel'
import { ExcelImportModal } from './ExcelImportModal'

describe('Composant partagé ExcelImportModal', () => {
  it('est accessible, permet de télécharger le modèle spécifique et importe les lignes valides en isolant les erreurs', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const onCompleted = vi.fn()
    const createFn = vi.fn(async (payload: { name: string }) => {
      if (payload.name === 'DOUBLON') {
        throw new ApiError('Niveau déjà existant.', 409, { detail: 'Niveau déjà existant.' })
      }
      return payload
    })

    const createObjectURL = vi.fn(() => 'blob:mock-xlsx')
    const revokeObjectURL = vi.fn()
    const origCreateObjectUrl = URL.createObjectURL
    const origRevokeObjectUrl = URL.revokeObjectURL
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL

    try {
      const { container } = render(
        <ExcelImportModal
          isOpen
          onClose={onClose}
          title="Importer des niveaux (Excel)"
          template={LEVELS_EXCEL_TEMPLATE}
          parseRow={parseLevelImportRow}
          importRows={(rows) => runBatchImport(rows, createFn)}
          onCompleted={onCompleted}
        />,
      )

      const axeResults = await axe(container)
      expect(axeResults.violations).toEqual([])

      await user.click(screen.getByRole('button', { name: /télécharger le modèle excel/i }))
      expect(createObjectURL).toHaveBeenCalledTimes(1)

      const bytes = buildXlsxBytes({
        ...LEVELS_EXCEL_TEMPLATE,
        sampleRows: [
          { name: 'SIL', order: '1' },
          { name: 'DOUBLON', order: '2' },
          { name: 'INVALIDE', order: 'abc' },
        ],
      })
      const uploadFile = new File([bytes.slice()], 'niveaux-import.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })

      const fileInput = screen.getByLabelText(/importer le fichier complété/i)
      await user.upload(fileInput, uploadFile)

      await waitFor(() => {
        expect(screen.getByText(/2 lignes valides/i)).toBeInTheDocument()
      })
      expect(screen.getByText(/1 ligne en erreur/i)).toBeInTheDocument()
      expect(screen.getByText(/entier >= 1 attendu/i)).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: /importer \(2\)/i }))

      await waitFor(() => {
        expect(
          screen.getByText(/1 élément importé avec succès, 1 erreur détectée\./i),
        ).toBeInTheDocument()
      })
      expect(screen.getByText(/niveau déjà existant/i)).toBeInTheDocument()
      expect(onCompleted).toHaveBeenCalledWith(1)
    } finally {
      URL.createObjectURL = origCreateObjectUrl
      URL.revokeObjectURL = origRevokeObjectUrl
    }
  })
})
