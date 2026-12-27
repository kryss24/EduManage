import type { SchoolPlan } from '../../api/types/schoolsUsers'
import { Modal, Alert, Input, Button } from '../../components/ui'
import { FirstAdminFields } from './FirstAdminFields'
import type { SchoolForm } from './useSchoolForm'

interface SchoolFormModalProps {
  form: SchoolForm
  saving: boolean
}

export function SchoolFormModal({ form, saving }: SchoolFormModalProps) {
  return (
    <Modal
      isOpen={form.formOpen}
      onClose={() => form.setFormOpen(false)}
      title={form.editing ? `Modifier ${form.editing.name}` : 'Ajouter une école'}
    >
      <form onSubmit={form.handleFormSubmit} className="space-y-4">
        {form.formError && <Alert variant="danger">{form.formError}</Alert>}

        <Input
          label="Nom de l'école"
          placeholder="Ex. École Les Palmiers"
          value={form.name}
          onChange={(e) => form.setName(e.target.value)}
          error={form.fieldErrors.name}
          required
        />

        <Input
          label="Ville"
          placeholder="Ex. Douala"
          value={form.city}
          onChange={(e) => form.setCity(e.target.value)}
          error={form.fieldErrors.city}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="school-plan"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Offre
            </label>
            <select
              id="school-plan"
              value={form.plan}
              onChange={(e) => form.setPlan(e.target.value as SchoolPlan)}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="STARTER">Starter</option>
              <option value="STANDARD">Standard</option>
              <option value="PREMIUM">Premium</option>
            </select>
          </div>

          <Input
            label="Devise"
            placeholder="XAF"
            maxLength={3}
            value={form.currency}
            onChange={(e) => form.setCurrency(e.target.value)}
            error={form.fieldErrors.currency}
            required
          />
        </div>

        <Input
          label="Fuseau horaire"
          placeholder="Africa/Douala"
          value={form.timezone}
          onChange={(e) => form.setTimezone(e.target.value)}
          error={form.fieldErrors.timezone}
          required
        />

        {!form.editing && <FirstAdminFields form={form} />}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => form.setFormOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
