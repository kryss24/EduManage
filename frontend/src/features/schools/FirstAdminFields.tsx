import { Input } from '../../components/ui'
import type { SchoolForm } from './useSchoolForm'

/** Facultatif : sans adresse, l'école est créée sans direction. */
export function FirstAdminFields({ form }: { form: SchoolForm }) {
  const { admin, setAdmin, fieldErrors } = form
  const hasEmail = admin.email.trim() !== ''
  return (
    <fieldset className="space-y-3 border-t border-[var(--color-ruling)] pt-4">
      <legend className="sr-only">Premier administrateur</legend>
      <div>
        <p className="font-semibold text-[var(--color-brand-navy)]">Premier administrateur</p>
        <p className="text-xs text-[var(--color-text-muted)]">
          Cette personne reçoit une invitation pour diriger l’école. Vous pouvez aussi l’inviter
          plus tard.
        </p>
      </div>
      <Input
        label="Adresse e-mail"
        type="email"
        placeholder="direction@ecole.cm"
        value={admin.email}
        onChange={(e) => setAdmin({ ...admin, email: e.target.value })}
        error={fieldErrors['admin.email']}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="Prénom"
          value={admin.first_name}
          onChange={(e) => setAdmin({ ...admin, first_name: e.target.value })}
          error={fieldErrors['admin.first_name']}
          required={hasEmail}
        />
        <Input
          label="Nom"
          value={admin.last_name}
          onChange={(e) => setAdmin({ ...admin, last_name: e.target.value })}
          error={fieldErrors['admin.last_name']}
          required={hasEmail}
        />
      </div>
    </fieldset>
  )
}
