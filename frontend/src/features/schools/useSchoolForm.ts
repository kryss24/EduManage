import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { extractFieldErrors, extractNestedErrors, getHumanErrorMessage } from '../../api/errors'
import type {
  FirstAdminInput,
  SchoolCreateInput,
  SchoolDto,
  SchoolInput,
  SchoolPlan,
} from '../../api/types/schoolsUsers'
import type { AuthSchool } from '../../types/auth'

const NO_ADMIN: FirstAdminInput = { email: '', first_name: '', last_name: '' }

interface SchoolFormParams {
  updateSchool: UseMutationResult<
    SchoolDto,
    Error,
    { id: string; payload: Partial<SchoolInput> },
    unknown
  >
  selectedSchool: AuthSchool | null
  setSelectedSchool: (school: AuthSchool | null) => void
  setFeedback: Dispatch<SetStateAction<string | null>>
  createSchool: UseMutationResult<SchoolDto, Error, SchoolCreateInput, unknown>
}

/** Formulaire de création et de modification d’une école. */
export function useSchoolForm({
  updateSchool,
  selectedSchool,
  setSelectedSchool,
  setFeedback,
  createSchool,
}: SchoolFormParams) {
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SchoolDto | null>(null)

  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [plan, setPlan] = useState<SchoolPlan>('STANDARD')
  const [currency, setCurrency] = useState('XAF')
  const [timezone, setTimezone] = useState('Africa/Douala')
  const [admin, setAdmin] = useState(NO_ADMIN)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const openCreateModal = () => {
    setEditing(null)
    setAdmin(NO_ADMIN)
    setName('')
    setCity('')
    setPlan('STANDARD')
    setCurrency('XAF')
    setTimezone('Africa/Douala')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEditModal = (item: SchoolDto) => {
    setEditing(item)
    setName(item.name)
    setCity(item.city)
    setPlan(item.plan)
    setCurrency(item.currency)
    setTimezone(item.timezone)
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})
    try {
      const payload = {
        name: name.trim(),
        city: city.trim(),
        plan,
        currency: currency.trim().toUpperCase(),
        timezone: timezone.trim(),
      }
      if (editing) {
        const updated = await updateSchool.mutateAsync({ id: editing.id, payload })
        if (selectedSchool?.id === updated.id) {
          setSelectedSchool({
            id: updated.id,
            name: updated.name,
            currency: updated.currency,
            timezone: updated.timezone,
          })
        }
        setFeedback(`L'école « ${updated.name} » a été mise à jour.`)
      } else {
        const created = await createSchool.mutateAsync({
          ...payload,
          // Une adresse vide : l'école est créée sans direction, à inviter plus tard
          admin: admin.email.trim()
            ? {
                email: admin.email.trim(),
                first_name: admin.first_name.trim(),
                last_name: admin.last_name.trim(),
              }
            : undefined,
        })
        setFeedback(
          admin.email.trim()
            ? `L'école « ${created.name} » a été créée. Une invitation part à ${admin.email.trim()}.`
            : `L'école « ${created.name} » a été créée.`,
        )
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors({ ...extractFieldErrors(err), ...extractNestedErrors(err, 'admin') })
      setFormError(getHumanErrorMessage(err))
    }
  }

  return {
    openCreateModal,
    openEditModal,
    formOpen,
    setFormOpen,
    editing,
    handleFormSubmit,
    formError,
    name,
    setName,
    fieldErrors,
    city,
    setCity,
    plan,
    setPlan,
    currency,
    setCurrency,
    timezone,
    setTimezone,
    admin,
    setAdmin,
  }
}

export type SchoolForm = ReturnType<typeof useSchoolForm>
