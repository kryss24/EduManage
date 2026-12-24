import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { LevelDto, LevelInput } from '../../api/generated/schema'

interface LevelFormParams {
  updateLevel: UseMutationResult<
    LevelDto,
    Error,
    { id: string; payload: Partial<LevelInput> },
    unknown
  >
  createLevel: UseMutationResult<LevelDto, Error, LevelInput, unknown>
}

/** Formulaire de création et de modification d’un niveau. */
export function useLevelForm({ updateLevel, createLevel }: LevelFormParams) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<LevelDto | null>(null)
  const [name, setName] = useState('')
  const [order, setOrder] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const openCreate = () => {
    setEditing(null)
    setName('')
    setOrder('')
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  const openEdit = (level: LevelDto) => {
    setEditing(level)
    setName(level.name)
    setOrder(String(level.order))
    setFormError(null)
    setFieldErrors({})
    setModalOpen(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})
    const parsedOrder = order.trim() ? Number(order) : undefined
    try {
      if (editing) {
        await updateLevel.mutateAsync({
          id: editing.id,
          payload: { name: name.trim(), order: parsedOrder },
        })
      } else {
        await createLevel.mutateAsync({
          name: name.trim(),
          order: parsedOrder,
        })
      }
      setModalOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  return {
    openCreate,
    openEdit,
    modalOpen,
    setModalOpen,
    editing,
    handleSubmit,
    formError,
    name,
    setName,
    fieldErrors,
    order,
    setOrder,
  }
}

export type LevelForm = ReturnType<typeof useLevelForm>
