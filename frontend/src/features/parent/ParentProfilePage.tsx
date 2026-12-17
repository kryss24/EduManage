import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { changePassword } from '../../api/resources/auth'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  PersonAvatar,
} from '../../components/ui'
import { useParentProfileQuery, useUpdateParentProfileMutation } from './hooks'

export function ParentProfilePage() {
  const profileQuery = useParentProfileQuery()
  const updateProfile = useUpdateParentProfileMutation()

  const [editOpen, setEditOpen] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [feedback, setFeedback] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  const profile = profileQuery.data

  const openModal = () => {
    if (!profile) return
    setFirstName(profile.first_name)
    setLastName(profile.last_name)
    setPhone(profile.phone)
    setOldPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setModalError(null)
    setFieldErrors({})
    setEditOpen(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!profile) return
    setModalError(null)
    setFieldErrors({})

    const wantsPasswordChange =
      oldPassword.length > 0 || newPassword.length > 0 || confirmPassword.length > 0

    if (wantsPasswordChange) {
      if (!oldPassword) {
        setFieldErrors({ old_password: ['Saisissez votre mot de passe actuel.'][0]! })
        return
      }
      if (newPassword.length < 12) {
        setFieldErrors({
          new_password: 'Le nouveau mot de passe doit contenir au moins 12 caractères.',
        })
        return
      }
      if (newPassword !== confirmPassword) {
        setFieldErrors({
          confirm_password: 'Les deux nouveaux mots de passe ne correspondent pas.',
        })
        return
      }
    }

    setSubmitting(true)
    try {
      await updateProfile.mutateAsync({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
      })

      if (wantsPasswordChange) {
        await changePassword({
          old_password: oldPassword,
          new_password: newPassword,
        })
      }

      setEditOpen(false)
      setFeedback(
        wantsPasswordChange
          ? 'Votre profil et votre mot de passe ont été mis à jour.'
          : 'Vos informations personnelles ont été mises à jour.',
      )
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setModalError(getHumanErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[var(--color-text)]">Profil parent</h1>
        <p className="text-xs text-[var(--color-text-muted)]">
          Consultez vos coordonnées et sécurisez votre accès.
        </p>
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      {profileQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(profileQuery.error)}</Alert>
      ) : profileQuery.isLoading || !profile ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement du profil...
        </p>
      ) : (
        <Card>
          <CardHeader className="flex items-center gap-3">
            <PersonAvatar firstName={profile.first_name} lastName={profile.last_name} size="lg" />
            <div className="min-w-0">
              <CardTitle className="truncate">
                {profile.first_name} {profile.last_name}
              </CardTitle>
              <p className="text-xs text-[var(--color-text-muted)]">
                {profile.children_count} enfant{profile.children_count > 1 ? 's' : ''} rattaché
                {profile.children_count > 1 ? 's' : ''}
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between gap-2 py-1.5 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">Nom complet</span>
              <span className="font-medium text-[var(--color-text)]">
                {profile.first_name} {profile.last_name}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">E-mail</span>
              <span className="font-medium text-[var(--color-text)] truncate">{profile.email}</span>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">Téléphone</span>
              <span className="font-medium text-[var(--color-text)]">
                {profile.phone || 'Non renseigné'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1.5">
              <span className="text-[var(--color-text-muted)]">Nombre d’enfants</span>
              <span className="font-semibold text-[var(--color-text)]">
                {profile.children_count}
              </span>
            </div>

            <Button type="button" className="w-full mt-2" onClick={openModal}>
              Modifier le nom / mot de passe
            </Button>
          </CardContent>
        </Card>
      )}

      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Modifier le profil et le mot de passe"
      >
        <form onSubmit={handleSave} className="space-y-3">
          {modalError && <Alert variant="danger">{modalError}</Alert>}

          <Input
            label="Prénom"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            error={fieldErrors.first_name}
            required
          />
          <Input
            label="Nom"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            error={fieldErrors.last_name}
            required
          />
          <Input
            label="Téléphone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={fieldErrors.phone}
            placeholder="+237 6..."
          />

          <div className="pt-2 border-t border-[var(--color-border)] space-y-3">
            <p className="text-xs font-semibold text-[var(--color-text-muted)]">
              Changer le mot de passe (facultatif)
            </p>
            <Input
              label="Mot de passe actuel"
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              error={fieldErrors.old_password}
            />
            <Input
              label="Nouveau mot de passe"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              error={fieldErrors.new_password}
              helperText="12 caractères minimum"
            />
            <Input
              label="Confirmer le nouveau mot de passe"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={fieldErrors.confirm_password}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" isLoading={submitting}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
