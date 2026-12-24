import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type {
  ClassroomDto,
  LevelDto,
  AcademicYearDto,
  ClassroomUpdateInput,
  ClassroomCreateInput,
} from '../../api/generated/schema'
import type { SchoolSettingsDto } from '../../api/types/schoolSettings'

interface ClassroomFormParams {
  levels: LevelDto[]
  settings: SchoolSettingsDto | undefined
  activeYear: AcademicYearDto | null
  years: AcademicYearDto[]
  updateClassroom: UseMutationResult<
    ClassroomDto,
    Error,
    { id: string; payload: ClassroomUpdateInput },
    unknown
  >
  createClassroom: UseMutationResult<ClassroomDto, Error, ClassroomCreateInput, unknown>
}

/** Formulaire de création et de modification d’une classe. */
export function useClassroomForm({
  levels,
  settings,
  activeYear,
  years,
  updateClassroom,
  createClassroom,
}: ClassroomFormParams) {
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ClassroomDto | null>(null)
  const [name, setName] = useState('')
  const [levelId, setLevelId] = useState('')
  const [capacity, setCapacity] = useState('')
  const [academicYearId, setAcademicYearId] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const openCreateModal = () => {
    setEditing(null)
    setName('')
    setLevelId(levels[0]?.id ?? '')
    setCapacity(settings?.default_class_capacity?.toString() ?? '')
    setAcademicYearId(activeYear?.id ?? years.find((y) => !y.is_archived)?.id ?? '')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEditModal = (classroom: ClassroomDto) => {
    setEditing(classroom)
    setName(classroom.name)
    setCapacity(classroom.capacity?.toString() ?? '')
    setLevelId(classroom.level)
    setAcademicYearId(classroom.academic_year)
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})
    const capacityValue = capacity.trim() ? Number(capacity) : null

    try {
      if (editing) {
        await updateClassroom.mutateAsync({
          id: editing.id,
          payload: { name: name.trim(), level: levelId, capacity: capacityValue },
        })
      } else {
        await createClassroom.mutateAsync({
          name: name.trim(),
          level: levelId,
          academic_year: academicYearId,
          capacity: capacityValue,
        })
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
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
    levelId,
    setLevelId,
    academicYearId,
    setAcademicYearId,
    capacity,
    setCapacity,
  }
}

export type ClassroomForm = ReturnType<typeof useClassroomForm>
