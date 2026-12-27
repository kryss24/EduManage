import type { ManageableUserRole } from '../../api/types/schoolsUsers'
import { SCHOOL_ROLE_LABELS } from '../spaces/posts'
import { Modal, Alert, Input, Button } from '../../components/ui'
import type { UserForm } from './useUserForm'

interface UserFormModalProps {
  form: UserForm
  creatableRoles: ManageableUserRole[]
  saving: boolean
}

export function UserFormModal({ form, creatableRoles, saving }: UserFormModalProps) {
  return (
    <Modal
      isOpen={form.formOpen}
      onClose={() => form.setFormOpen(false)}
      title={
        form.editing
          ? `Modifier ${form.editing.first_name} ${form.editing.last_name}`
          : 'Ajouter un utilisateur'
      }
    >
      <form onSubmit={form.handleSubmit} className="space-y-4">
        {form.formError && <Alert variant="danger">{form.formError}</Alert>}

        {!form.editing && (
          <Alert variant="info">
            Aucun mot de passe n’est défini ici : un lien d’invitation sera envoyé à cette adresse
            e-mail. Une personne qui a déjà un compte EduManage garde le sien et accepte le poste à
            sa prochaine connexion.
          </Alert>
        )}

        <Input
          label="Adresse e-mail"
          type="email"
          placeholder="nom@ecole-demo.test"
          value={form.email}
          onChange={(e) => form.setEmail(e.target.value)}
          error={form.fieldErrors.email}
          disabled={Boolean(form.editing)}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Prénom"
            value={form.firstName}
            onChange={(e) => form.setFirstName(e.target.value)}
            error={form.fieldErrors.first_name}
            required
          />
          <Input
            label="Nom"
            value={form.lastName}
            onChange={(e) => form.setLastName(e.target.value)}
            error={form.fieldErrors.last_name}
            required
          />
        </div>

        <Input
          label="Téléphone"
          placeholder="+237 670000000"
          value={form.phone}
          onChange={(e) => form.setPhone(e.target.value)}
          error={form.fieldErrors.phone}
        />

        <div>
          <label
            htmlFor="user-role-select"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Rôle
          </label>
          <select
            id="user-role-select"
            value={form.role}
            onChange={(e) => form.setRole(e.target.value as ManageableUserRole)}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            {creatableRoles.map((optionRole) => (
              <option key={optionRole} value={optionRole}>
                {SCHOOL_ROLE_LABELS[optionRole]}
              </option>
            ))}
          </select>
          {form.fieldErrors.role && (
            <p className="text-xs text-[var(--color-danger)] mt-1">{form.fieldErrors.role}</p>
          )}
        </div>

        <div className="flex justify-end gap-x-4 pt-2">
          <Button type="button" variant="secondary" onClick={() => form.setFormOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={saving}>
            {form.editing ? 'Enregistrer' : "Créer et envoyer l'invitation"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
