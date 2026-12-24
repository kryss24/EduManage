import { useState, useEffect } from 'react'
import type { NavigateFunction, SetURLSearchParams } from 'react-router-dom'

interface LeaveGridParams {
  forgetKey: () => void
  setSearchParams: SetURLSearchParams
  effectiveSequenceId: string
  hasUnsavedChanges: boolean
  navigate: NavigateFunction
}

/** Prévient avant de quitter une grille dont des notes ne sont pas enregistrées. */
export function useLeaveGrid({
  forgetKey,
  setSearchParams,
  effectiveSequenceId,
  hasUnsavedChanges,
  navigate,
}: LeaveGridParams) {
  const [pendingAction, setPendingAction] = useState<
    null | { type: 'back' } | { type: 'sequence'; sequenceId: string }
  >(null)

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const executeSequenceChange = (nextSequenceId: string) => {
    forgetKey()
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('sequence', nextSequenceId)
      return next
    })
  }

  const requestSequenceChange = (nextSequenceId: string) => {
    if (nextSequenceId === effectiveSequenceId) return
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'sequence', sequenceId: nextSequenceId })
      return
    }
    executeSequenceChange(nextSequenceId)
  }

  const requestBack = () => {
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'back' })
      return
    }
    navigate('/grades')
  }

  return {
    requestBack,
    requestSequenceChange,
    pendingAction,
    setPendingAction,
    executeSequenceChange,
  }
}

export type LeaveGrid = ReturnType<typeof useLeaveGrid>
