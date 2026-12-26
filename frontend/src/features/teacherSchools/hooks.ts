import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { queryKeys } from '../../api/queryKeys'
import { answerTeacherSchoolRequest, listTeacherSchools } from '../../api/resources/teacherSchools'
import { useAuth } from '../../auth/AuthContext'
import type { AuthSchool } from '../../types/auth'
import { loadLastSchool, saveLastSchool } from '../offline/db'

export function useTeacherSchoolsQuery() {
  const { user, effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.teacherSchools(effectiveSchoolId),
    queryFn: listTeacherSchools,
    enabled: user?.role === 'TEACHER',
    placeholderData: keepPreviousData,
  })
}

export function useAnswerTeacherSchoolMutation() {
  const { effectiveSchoolId } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) =>
      answerTeacherSchoolRequest(id, accept),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.teacherSchools(effectiveSchoolId) }),
  })
}

/** Ouvre une école choisie par l'enseignant et la retient pour la prochaine fois. */
export function useSelectSchool() {
  const { user, setSelectedSchool } = useAuth()
  const owner = user?.id
  return useCallback(
    ({ id, name, currency, timezone }: AuthSchool) => {
      const school = { id, name, currency, timezone }
      setSelectedSchool(school)
      if (owner) void saveLastSchool(owner, school).catch(() => undefined)
    },
    [owner, setSelectedSchool],
  )
}

/** Changer d'école quitte la page ouverte : elle appartient à l'école précédente. */
export function useOpenSchool() {
  const selectSchool = useSelectSchool()
  const navigate = useNavigate()
  return (school: AuthSchool) => {
    selectSchool(school)
    navigate('/dashboard')
  }
}

export function useLastSchoolId(): string | null {
  const { user, selectedSchoolId } = useAuth()
  const owner = user?.id
  const [stored, setStored] = useState<string | null>(null)

  useEffect(() => {
    if (!owner) return
    let active = true
    loadLastSchool(owner).then(
      (school) => {
        if (active) setStored(school?.id ?? null)
      },
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [owner])

  return selectedSchoolId ?? stored
}
