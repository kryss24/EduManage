import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto } from '../../api/generated/schema'
import type { SubjectDto, SubjectInput } from '../../api/types/teachersSubjects'
import { useClassroomTeachersQuery } from '../teachers/hooks'

interface SubjectFormParams {
  classroomFilter: string
  classrooms: ClassroomDto[]
  updateSubject: UseMutationResult<
    SubjectDto,
    Error,
    { id: string; payload: Partial<Pick<SubjectInput, 'name' | 'coefficient' | 'teacher'>> },
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
  createSubject: UseMutationResult<SubjectDto, Error, SubjectInput, unknown>
}

/** Formulaire de création et de modification d’une matière. */
export function useSubjectForm({
  classroomFilter,
  classrooms,
  updateSubject,
  setFeedback,
  createSubject,
}: SubjectFormParams) {
  const [formOpen, setFormOpen] = useState(false)
  const [editingSubject, setEditingSubject] = useState<SubjectDto | null>(null)
  const [formClassroomId, setFormClassroomId] = useState('')
  const [formTeacherId, setFormTeacherId] = useState('')
  const [formName, setFormName] = useState('')
  const [formCoeff, setFormCoeff] = useState('2')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const formTeachersQuery = useClassroomTeachersQuery(
    formOpen ? formClassroomId || undefined : undefined,
  )

  const assignedFormTeachers = [
    formTeachersQuery.data?.fr_teacher,
    formTeachersQuery.data?.en_teacher,
  ].filter((t): t is NonNullable<typeof t> => Boolean(t))

  const openCreateModal = () => {
    const defaultClass = classroomFilter || classrooms[0]?.id || ''
    setEditingSubject(null)
    setFormClassroomId(defaultClass)
    setFormTeacherId('')
    setFormName('')
    setFormCoeff('2')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEditModal = (subject: SubjectDto) => {
    setEditingSubject(subject)
    setFormClassroomId(subject.classroom)
    setFormTeacherId(subject.teacher)
    setFormName(subject.name)
    setFormCoeff(String(subject.coefficient))
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})

    const coefValue = Number(formCoeff)
    if (!Number.isInteger(coefValue) || coefValue < 1) {
      setFieldErrors({ coefficient: 'Le coefficient doit être un entier supérieur ou égal à 1.' })
      return
    }

    try {
      if (editingSubject) {
        const updated = await updateSubject.mutateAsync({
          id: editingSubject.id,
          payload: {
            name: formName.trim(),
            coefficient: coefValue,
            teacher: formTeacherId,
          },
        })
        setFeedback(`La matière « ${updated.name} » a été mise à jour.`)
      } else {
        const created = await createSubject.mutateAsync({
          classroom: formClassroomId,
          teacher: formTeacherId,
          name: formName.trim(),
          coefficient: coefValue,
        })
        setFeedback(`La matière « ${created.name} » a été ajoutée à ${created.classroom_name}.`)
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  return {
    openEditModal,
    openCreateModal,
    formOpen,
    setFormOpen,
    editingSubject,
    handleFormSubmit,
    formError,
    formClassroomId,
    setFormClassroomId,
    setFormTeacherId,
    fieldErrors,
    formName,
    setFormName,
    formTeacherId,
    assignedFormTeachers,
    formTeachersQuery,
    formCoeff,
    setFormCoeff,
  }
}

export type SubjectForm = ReturnType<typeof useSubjectForm>
