import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import * as usersApi from '../../api/resources/users'
import type {
  SchoolUserDto,
  ManageableUserRole,
  CreateSchoolUserResponse,
  CreateSchoolUserInput,
} from '../../api/types/schoolsUsers'

interface UserFormParams {
  updateMutation: UseMutationResult<
    SchoolUserDto,
    Error,
    { id: string; payload: usersApi.ListUsersParams | Parameters<typeof usersApi.updateUser>[1] },
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
  createMutation: UseMutationResult<CreateSchoolUserResponse, Error, CreateSchoolUserInput, unknown>
}

/** Formulaire d’un compte utilisateur. */
export function useUserForm({ updateMutation, setFeedback, createMutation }: UserFormParams) {
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SchoolUserDto | null>(null)
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<ManageableUserRole>('TEACHER')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const openCreate = () => {
    setEditing(null)
    setEmail('')
    setFirstName('')
    setLastName('')
    setPhone('')
    setRole('TEACHER')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEdit = (target: SchoolUserDto) => {
    setEditing(target)
    setEmail(target.email)
    setFirstName(target.first_name)
    setLastName(target.last_name)
    setPhone(target.phone ?? '')
    setRole(target.role)
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})
    try {
      if (editing) {
        const updated = await updateMutation.mutateAsync({
          id: editing.id,
          payload: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            phone: phone.trim(),
            role,
          },
        })
        setFeedback(`Le compte de ${updated.first_name} ${updated.last_name} a été mis à jour.`)
      } else {
        const created = await createMutation.mutateAsync({
          email: email.trim(),
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          phone: phone.trim() || undefined,
          role,
        })
        setFeedback(
          `Compte créé pour ${created.first_name} ${created.last_name}. Un lien d'invitation a été envoyé par e-mail.`,
        )
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  return {
    openCreate,
    openEdit,
    formOpen,
    setFormOpen,
    editing,
    handleSubmit,
    formError,
    email,
    setEmail,
    fieldErrors,
    firstName,
    setFirstName,
    lastName,
    setLastName,
    phone,
    setPhone,
    role,
    setRole,
  }
}

export type UserForm = ReturnType<typeof useUserForm>
