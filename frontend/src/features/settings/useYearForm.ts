import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { AcademicYearDto, AcademicYearInput } from '../../api/generated/schema'

interface YearFormParams {
  updateYear: UseMutationResult<
    AcademicYearDto,
    Error,
    { id: string; payload: Partial<AcademicYearInput> },
    unknown
  >
  createYear: UseMutationResult<AcademicYearDto, Error, AcademicYearInput, unknown>
}

/** Formulaire de création et de modification d’une année scolaire. */
export function useYearForm({ updateYear, createYear }: YearFormParams) {
  const [yearModalOpen, setYearModalOpen] = useState(false)
  const [editingYear, setEditingYear] = useState<AcademicYearDto | null>(null)
  const [label, setLabel] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [yearError, setYearError] = useState<string | null>(null)
  const [yearFieldErrors, setYearFieldErrors] = useState<Record<string, string>>({})

  const openCreateYear = () => {
    setEditingYear(null)
    setLabel('')
    setStartDate('')
    setEndDate('')
    setYearError(null)
    setYearFieldErrors({})
    setYearModalOpen(true)
  }

  const openEditYear = (year: AcademicYearDto) => {
    setEditingYear(year)
    setLabel(year.label)
    setStartDate(year.start_date)
    setEndDate(year.end_date)
    setYearError(null)
    setYearFieldErrors({})
    setYearModalOpen(true)
  }

  const handleYearSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setYearError(null)
    setYearFieldErrors({})
    try {
      if (editingYear) {
        await updateYear.mutateAsync({
          id: editingYear.id,
          payload: { label: label.trim(), start_date: startDate, end_date: endDate },
        })
      } else {
        await createYear.mutateAsync({
          label: label.trim(),
          start_date: startDate,
          end_date: endDate,
        })
      }
      setYearModalOpen(false)
    } catch (err) {
      setYearFieldErrors(extractFieldErrors(err))
      setYearError(getHumanErrorMessage(err))
    }
  }

  return {
    openCreateYear,
    openEditYear,
    yearModalOpen,
    setYearModalOpen,
    editingYear,
    handleYearSubmit,
    yearError,
    label,
    setLabel,
    yearFieldErrors,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
  }
}

export type YearForm = ReturnType<typeof useYearForm>
