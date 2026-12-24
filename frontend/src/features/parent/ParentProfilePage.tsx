import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ParentProfileDto } from '../../api/types/parent'
import { useAuth } from '../../auth'
import { Alert, Button, Input, Modal } from '../../components/ui'
import { InstallAppButton } from '../../pwa/InstallAppButton'
import {
  useParentChildrenQuery,
  useParentProfileQuery,
  useUpdateParentProfileMutation,
} from './hooks'
import { ParentSheet, SheetLoading, SheetSection, SheetTitle } from './ParentSheet'

const MIN_PASSWORD_LENGTH = 12

function IdentityLine({
  label,
  value,
  handwritten = false,
}: {
  label: string
  value: string
  handwritten?: boolean
}) {
  return (
    <div className="border-b border-[#a9b8cf] pb-1">
      <dt className="text-xs text-[var(--color-text-muted)]">{label}</dt>
      <dd
        className={`break-words text-[var(--color-brand-navy)] ${
          handwritten ? 'font-cursive text-lg leading-relaxed' : 'text-base font-semibold'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

export function ParentProfilePage() {
  const profileQuery = useParentProfileQuery()
  const childrenQuery = useParentChildrenQuery()
  const [openForm, setOpenForm] = useState<'identity' | 'password' | null>(null)
  const [saved, setSaved] = useState(false)

  const profile = profileQuery.data
  const childrenList = childrenQuery.data?.results ?? []

  return (
    <ParentSheet margin>
      <SheetTitle>Mon profil</SheetTitle>
      {saved && (
        <Alert variant="success" onClose={() => setSaved(false)}>
          Vos informations ont été mises à jour.
        </Alert>
      )}

      {profileQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(profileQuery.error)}</Alert>
      ) : !profile ? (
        <SheetLoading>Chargement du profil...</SheetLoading>
      ) : (
        <>
          <dl className="mt-4 space-y-4">
            <IdentityLine
              label="Nom et prénom"
              value={`${profile.first_name} ${profile.last_name}`}
              handwritten
            />
            <IdentityLine label="E-mail" value={profile.email} />
            <IdentityLine label="Téléphone" value={profile.phone || 'Non renseigné'} />
          </dl>

          <SheetSection title={`Mes enfants (${profile.children_count})`}>
            {childrenQuery.isError ? (
              <Alert variant="danger">{getHumanErrorMessage(childrenQuery.error)}</Alert>
            ) : (
              <ul className="divide-y divide-[var(--color-ruling)]">
                {childrenList.map((child) => {
                  const teachers = [
                    child.fr_teacher_name && `Français : ${child.fr_teacher_name}`,
                    child.en_teacher_name && `Anglais : ${child.en_teacher_name}`,
                  ].filter(Boolean)
                  return (
                    <li key={child.student_id} className="py-2.5">
                      <p className="text-base font-semibold">
                        {child.first_name} {child.last_name}, {child.classroom_name}
                      </p>
                      {teachers.length > 0 && (
                        <p className="text-xs text-[var(--color-text-muted)]">
                          {teachers.join(' · ')}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </SheetSection>

          <div className="mt-6 space-y-3">
            <Button
              type="button"
              className="w-full"
              onClick={() => {
                setSaved(false)
                setOpenForm('identity')
              }}
            >
              Modifier mes informations
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => setOpenForm('password')}
            >
              Changer le mot de passe
            </Button>
            <InstallAppButton className="block w-full text-center text-sm text-[var(--color-action)] underline" />
          </div>

          {openForm === 'identity' && (
            <IdentityModal
              profile={profile}
              onClose={() => setOpenForm(null)}
              onSaved={() => {
                setOpenForm(null)
                setSaved(true)
              }}
            />
          )}
          {openForm === 'password' && <PasswordModal onClose={() => setOpenForm(null)} />}
        </>
      )}
    </ParentSheet>
  )
}

function IdentityModal({
  profile,
  onClose,
  onSaved,
}: {
  profile: ParentProfileDto
  onClose: () => void
  onSaved: () => void
}) {
  const updateProfile = useUpdateParentProfileMutation()
  const [firstName, setFirstName] = useState(profile.first_name)
  const [lastName, setLastName] = useState(profile.last_name)
  const [phone, setPhone] = useState(profile.phone)
  const fieldErrors = updateProfile.error ? extractFieldErrors(updateProfile.error) : {}

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    updateProfile.mutate(
      { first_name: firstName.trim(), last_name: lastName.trim(), phone: phone.trim() },
      { onSuccess: onSaved },
    )
  }

  return (
    <Modal isOpen onClose={onClose} title="Modifier mes informations">
      <form onSubmit={handleSubmit} className="space-y-3">
        {updateProfile.isError && (
          <Alert variant="danger">{getHumanErrorMessage(updateProfile.error)}</Alert>
        )}
        <Input
          label="Prénom"
          autoComplete="given-name"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          error={fieldErrors.first_name}
          required
        />
        <Input
          label="Nom"
          autoComplete="family-name"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          error={fieldErrors.last_name}
          required
        />
        <Input
          label="Téléphone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={fieldErrors.phone}
          placeholder="+237 6..."
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" isLoading={updateProfile.isPending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** L'API ferme toutes les sessions après un changement : retour à la connexion. */
function PasswordModal({ onClose }: { onClose: () => void }) {
  const { changePassword } = useAuth()
  const navigate = useNavigate()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setFieldErrors({
        new_password: `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
      })
      return
    }
    if (newPassword !== confirmation) {
      setFieldErrors({ confirmation: 'Les deux mots de passe ne correspondent pas.' })
      return
    }

    setSubmitting(true)
    try {
      await changePassword(oldPassword, newPassword)
      navigate('/login', { replace: true })
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setError(getHumanErrorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Changer le mot de passe">
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <Alert variant="danger">{error}</Alert>}
        <p className="text-sm text-[var(--color-text-muted)]">
          Vous devrez ensuite vous reconnecter avec le nouveau mot de passe.
        </p>
        <Input
          label="Mot de passe actuel"
          type="password"
          autoComplete="current-password"
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          error={fieldErrors.old_password}
          required
        />
        <Input
          label="Nouveau mot de passe"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          error={fieldErrors.new_password}
          helperText={`${MIN_PASSWORD_LENGTH} caractères minimum`}
          required
        />
        <Input
          label="Confirmer le nouveau mot de passe"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          error={fieldErrors.confirmation}
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" isLoading={submitting}>
            Changer le mot de passe
          </Button>
        </div>
      </form>
    </Modal>
  )
}
