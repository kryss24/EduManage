import { useRef, type KeyboardEvent } from 'react'
import type { GradeGridRowDto } from '../../api/types/grades'

/** Passage d'un élève à l'autre au clavier dans la grille de notes. */
export function useGradeInputs(visibleRows: GradeGridRowDto[]) {
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const registerInput = (studentId: string, input: HTMLInputElement | null) => {
    inputRefs.current[studentId] = input
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>, visibleIdx: number) => {
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault()
      const nextRow = visibleRows[visibleIdx + 1]
      if (nextRow) {
        inputRefs.current[nextRow.student]?.focus()
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      const prevRow = visibleRows[visibleIdx - 1]
      if (prevRow) {
        inputRefs.current[prevRow.student]?.focus()
      }
    }
  }

  return { registerInput, handleInputKeyDown }
}
