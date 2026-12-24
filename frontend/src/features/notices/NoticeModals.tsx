import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SchoolNoticeDto } from '../../api/types/schoolNotices'
import { Modal, Alert, Button } from '../../components/ui'
import { FIELD_CLASS } from '../settings/SettingFields'
import { useSchoolNoticeMutations } from './hooks'

export function RejectModal({
  notice,
  onClose,
  onDone,
}: {
  notice: SchoolNoticeDto
  onClose: () => void
  onDone: () => void
}) {
  const { rejectNotice } = useSchoolNoticeMutations()
  const [reason, setReason] = useState('')

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      await rejectNotice.mutateAsync({ notice, reason: reason.trim() })
      onDone()
    } catch {
      // L'erreur est affichée dans la fenêtre
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Refuser ce mot">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        {rejectNotice.isError && (
          <Alert variant="danger">{getHumanErrorMessage(rejectNotice.error)}</Alert>
        )}
        <p className="text-sm break-words">« {notice.message} »</p>
        <div>
          <label htmlFor="reject-reason" className="mb-1 block text-sm font-medium">
            Motif pour l’enseignant
          </label>
          <textarea
            id="reject-reason"
            rows={3}
            required
            maxLength={200}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={FIELD_CLASS}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" variant="danger" isLoading={rejectNotice.isPending}>
            Refuser
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function DeleteModal({ notice, onClose }: { notice: SchoolNoticeDto; onClose: () => void }) {
  const { deleteNotice } = useSchoolNoticeMutations()

  const handleDelete = async () => {
    try {
      await deleteNotice.mutateAsync(notice.id)
      onClose()
    } catch {
      // L'erreur est affichée dans la fenêtre
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Supprimer ce mot"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="danger"
            isLoading={deleteNotice.isPending}
            onClick={() => void handleDelete()}
          >
            Supprimer
          </Button>
        </>
      }
    >
      {deleteNotice.isError && (
        <Alert variant="danger">{getHumanErrorMessage(deleteNotice.error)}</Alert>
      )}
      <p className="text-sm break-words">« {notice.message} »</p>
      {notice.status === 'PUBLISHED' && (
        <p className="mt-2 text-sm">Les parents ne le verront plus.</p>
      )}
    </Modal>
  )
}
