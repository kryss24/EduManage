import type { UseMutationResult } from '@tanstack/react-query'
import type {
  GuardianRelationship,
  StudentGuardianDto,
  AttachGuardianInput,
} from '../../api/types/students'
import { Modal, Alert, Button, Input } from '../../components/ui'
import { guardianInviteHint } from '../invitations/guardianInvitation'
import { InviteCheckbox } from '../invitations/InviteCheckbox'
import type { GuardianForm } from './useGuardianForm'

interface AttachGuardianModalProps {
  guardianForm: GuardianForm
  guardianError: string | null
  attachGuardian: UseMutationResult<
    StudentGuardianDto,
    Error,
    { studentId: string; payload: AttachGuardianInput },
    unknown
  >
}

export function AttachGuardianModal({
  guardianForm,
  guardianError,
  attachGuardian,
}: AttachGuardianModalProps) {
  return (
    <Modal
      isOpen={guardianForm.attachOpen}
      onClose={() => guardianForm.setAttachOpen(false)}
      title="Rattacher un tuteur"
    >
      <form onSubmit={guardianForm.handleAttachGuardian} className="space-y-4">
        {guardianError && <Alert variant="danger">{guardianError}</Alert>}

        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={guardianForm.attachMode === 'new' ? 'primary' : 'secondary'}
            onClick={() => guardianForm.chooseMode('new')}
          >
            Nouveau tuteur
          </Button>
          <Button
            type="button"
            size="sm"
            variant={guardianForm.attachMode === 'existing' ? 'primary' : 'secondary'}
            onClick={() => guardianForm.chooseMode('existing')}
          >
            Tuteur existant
          </Button>
        </div>

        {guardianForm.attachMode === 'existing' ? (
          <div>
            <label
              htmlFor="existing-guardian-select"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Sélectionner un tuteur de l’école
            </label>
            <select
              id="existing-guardian-select"
              value={guardianForm.selectedGuardianId}
              onChange={(e) => guardianForm.setSelectedGuardianId(e.target.value)}
              required
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Choisir un tuteur...</option>
              {guardianForm.availableExistingGuardians.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.first_name} {g.last_name} ({g.phone})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Prénom"
                value={guardianForm.gFirstName}
                onChange={(e) => guardianForm.setGFirstName(e.target.value)}
              />
              <Input
                label="Nom"
                value={guardianForm.gLastName}
                onChange={(e) => guardianForm.setGLastName(e.target.value)}
                required
              />
            </div>
            <Input
              label="Téléphone"
              placeholder="+237 670000000"
              value={guardianForm.gPhone}
              onChange={(e) => guardianForm.setGPhone(e.target.value)}
              required
            />
            <Input
              label="E-mail (optionnel)"
              type="email"
              value={guardianForm.gEmail}
              onChange={(e) => guardianForm.setGEmail(e.target.value)}
            />
          </>
        )}

        <div>
          <label
            htmlFor="attach-relationship-select"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Lien de parenté
          </label>
          <select
            id="attach-relationship-select"
            value={guardianForm.gRelationship}
            onChange={(e) => guardianForm.setGRelationship(e.target.value as GuardianRelationship)}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="FATHER">Père</option>
            <option value="MOTHER">Mère</option>
            <option value="TUTOR">Tuteur</option>
            <option value="OTHER">Autre</option>
          </select>
        </div>

        {guardianForm.canInvite && guardianForm.invited && !guardianForm.invited.has_account && (
          <InviteCheckbox
            checked={guardianForm.createAccount}
            onChange={guardianForm.setInvite}
            disabled={!guardianForm.invited.email?.trim()}
            hint={guardianInviteHint(guardianForm.invited)}
          />
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => guardianForm.setAttachOpen(false)}
          >
            Annuler
          </Button>
          <Button type="submit" isLoading={attachGuardian.isPending}>
            Rattacher
          </Button>
        </div>
      </form>
    </Modal>
  )
}
