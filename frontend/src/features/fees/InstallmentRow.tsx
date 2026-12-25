import { Input, Button } from '../../components/ui'
import type { EditableInstallment } from './feeDraft'
import type { FeeEditor } from './useFeeEditor'

interface InstallmentRowProps {
  inst: EditableInstallment
  idx: number
  editable: boolean
  editor: FeeEditor
}

export function InstallmentRow({ inst, idx, editable, editor }: InstallmentRowProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] items-end">
      <div className="sm:col-span-4">
        <Input
          label={`Libellé tranche ${idx + 1}`}
          value={inst.label}
          disabled={!editable}
          onChange={(e) =>
            editor.updateActiveDraft((prev) => ({
              ...prev,
              installments: prev.installments.map((row) =>
                row.key === inst.key ? { ...row, label: e.target.value } : row,
              ),
            }))
          }
          required
        />
      </div>
      <div className="sm:col-span-3">
        <Input
          label={`Montant ${idx + 1} (FCFA)`}
          type="number"
          min={0}
          step={1}
          value={inst.amount}
          disabled={!editable}
          onChange={(e) =>
            editor.updateActiveDraft((prev) => ({
              ...prev,
              installments: prev.installments.map((row) =>
                row.key === inst.key ? { ...row, amount: e.target.value } : row,
              ),
            }))
          }
          required
        />
      </div>
      <div className="sm:col-span-3">
        <Input
          label={`Échéance ${idx + 1}`}
          type="date"
          value={inst.due_date}
          disabled={!editable}
          onChange={(e) =>
            editor.updateActiveDraft((prev) => ({
              ...prev,
              installments: prev.installments.map((row) =>
                row.key === inst.key ? { ...row, due_date: e.target.value } : row,
              ),
            }))
          }
          required
        />
      </div>
      <div className="sm:col-span-2 flex justify-end">
        {editable && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={editor.installments.length <= 1}
            onClick={() => editor.handleRemoveInstallment(inst.key)}
            aria-label={`Supprimer ${inst.label || `tranche ${idx + 1}`}`}
          >
            Retirer
          </Button>
        )}
      </div>
    </div>
  )
}
