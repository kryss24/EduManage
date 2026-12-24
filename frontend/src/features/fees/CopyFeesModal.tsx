import type { UseMutationResult } from '@tanstack/react-query'
import type {
  FeeClassroomOverviewDto,
  FeeCopyResponseDto,
  FeeCopyInput,
} from '../../api/types/fees'
import { Modal, Alert, Badge, Button } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import type { FeeCopy } from './useFeeCopy'
import type { FeeEditor } from './useFeeEditor'

interface CopyFeesModalProps {
  copy: FeeCopy
  selectedClassroom: FeeClassroomOverviewDto | undefined
  editor: FeeEditor
  copyConfigs: UseMutationResult<FeeCopyResponseDto, Error, FeeCopyInput, unknown>
}

export function CopyFeesModal({
  copy,
  selectedClassroom,
  editor,
  copyConfigs,
}: CopyFeesModalProps) {
  return (
    <Modal
      isOpen={copy.copyOpen}
      onClose={() => copy.setCopyOpen(false)}
      title={`Copier la pension de ${selectedClassroom?.classroom_name ?? ''}`}
    >
      <form onSubmit={copy.handleCopySubmit} className="space-y-4">
        {copy.copyError && <Alert variant="danger">{copy.copyError}</Alert>}

        <p className="text-sm text-[var(--color-text-muted)]">
          Sélectionnez les classes qui recevront la même structure (
          {formatMoney(editor.parsedTotal)}, {editor.installments.length} tranches).
        </p>

        <div className="space-y-2 max-h-60 overflow-y-auto border border-[var(--color-border)] rounded-lg p-3">
          {copy.otherClassrooms.map((cls) => {
            const checked = copy.copyTargets.includes(cls.classroom)
            const checkboxId = `copy-target-${cls.classroom}`
            return (
              <div
                key={cls.classroom}
                className="flex items-center justify-between gap-2 text-sm py-1"
              >
                <label htmlFor={checkboxId} className="flex items-center gap-2 cursor-pointer">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      copy.setCopyTargets((prev) =>
                        e.target.checked
                          ? [...prev, cls.classroom]
                          : prev.filter((id) => id !== cls.classroom),
                      )
                    }}
                  />
                  <span className="font-medium text-[var(--color-text)]">{cls.classroom_name}</span>
                </label>
                <Badge variant={cls.is_configured ? 'warning' : 'neutral'}>
                  {cls.is_configured ? 'Déjà configurée' : 'Non configurée'}
                </Badge>
              </div>
            )
          })}
        </div>

        <label className="flex items-center gap-2 text-sm text-[var(--color-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={copy.copyOverwrite}
            onChange={(e) => copy.setCopyOverwrite(e.target.checked)}
          />
          Remplacer les configurations existantes sur les classes cochées
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => copy.setCopyOpen(false)}>
            Annuler
          </Button>
          <Button
            type="submit"
            disabled={copy.copyTargets.length === 0}
            isLoading={copyConfigs.isPending}
          >
            Copier la configuration
          </Button>
        </div>
      </form>
    </Modal>
  )
}
