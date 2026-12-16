import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AcademicYearInput,
  ClassroomCreateInput,
  ClassroomUpdateInput,
  LevelInput,
  SequencePeriodInput,
} from '../../api/generated/schema'
import { queryKeys } from '../../api/queryKeys'
import * as academicsApi from '../../api/resources/academics'
import { useAuth } from '../../auth'

export function useYearsQuery(params: academicsApi.ListYearsParams = {}) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.academics.years(effectiveSchoolId, { ...params }),
    queryFn: () => academicsApi.listYears(params),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useYearSequencesQuery(yearId: string | null) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.academics.yearSequences(effectiveSchoolId, yearId ?? ''),
    queryFn: () =>
      academicsApi.listSequences({
        academic_year: yearId ?? undefined,
        ordering: 'number',
        page_size: 20,
      }),
    enabled: Boolean(effectiveSchoolId && yearId),
  })
}

export function useLevelsQuery(params: academicsApi.ListLevelsParams = {}) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.academics.levels(effectiveSchoolId, { ...params }),
    queryFn: () => academicsApi.listLevels(params),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useClassroomsQuery(params: academicsApi.ListClassroomsParams = {}) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.academics.classrooms(effectiveSchoolId, { ...params }),
    queryFn: () => academicsApi.listClassrooms(params),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useClassroomQuery(classroomId: string | undefined) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.academics.classroom(effectiveSchoolId, classroomId ?? ''),
    queryFn: () => academicsApi.getClassroom(classroomId!),
    enabled: Boolean(effectiveSchoolId && classroomId),
  })
}

function useInvalidateAcademics() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  return () =>
    queryClient.invalidateQueries({
      queryKey: ['school', effectiveSchoolId ?? 'no-school', 'academics'],
    })
}

export function useYearMutations() {
  const invalidate = useInvalidateAcademics()
  return {
    createYear: useMutation({
      mutationFn: (payload: AcademicYearInput) => academicsApi.createYear(payload),
      onSuccess: invalidate,
    }),
    updateYear: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<AcademicYearInput> }) =>
        academicsApi.updateYear(id, payload),
      onSuccess: invalidate,
    }),
    deleteYear: useMutation({
      mutationFn: (id: string) => academicsApi.deleteYear(id),
      onSuccess: invalidate,
    }),
    activateYear: useMutation({
      mutationFn: (id: string) => academicsApi.activateYear(id),
      onSuccess: invalidate,
    }),
    archiveYear: useMutation({
      mutationFn: (id: string) => academicsApi.archiveYear(id),
      onSuccess: invalidate,
    }),
    generateSequences: useMutation({
      mutationFn: ({ yearId, periods }: { yearId: string; periods: SequencePeriodInput[] }) =>
        academicsApi.generateSequences(yearId, periods),
      onSuccess: invalidate,
    }),
    deleteSequence: useMutation({
      mutationFn: (id: string) => academicsApi.deleteSequence(id),
      onSuccess: invalidate,
    }),
  }
}

export function useLevelMutations() {
  const invalidate = useInvalidateAcademics()
  return {
    createLevel: useMutation({
      mutationFn: (payload: LevelInput) => academicsApi.createLevel(payload),
      onSuccess: invalidate,
    }),
    updateLevel: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<LevelInput> }) =>
        academicsApi.updateLevel(id, payload),
      onSuccess: invalidate,
    }),
    deleteLevel: useMutation({
      mutationFn: (id: string) => academicsApi.deleteLevel(id),
      onSuccess: invalidate,
    }),
  }
}

export function useClassroomMutations() {
  const invalidate = useInvalidateAcademics()
  return {
    createClassroom: useMutation({
      mutationFn: (payload: ClassroomCreateInput) => academicsApi.createClassroom(payload),
      onSuccess: invalidate,
    }),
    updateClassroom: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: ClassroomUpdateInput }) =>
        academicsApi.updateClassroom(id, payload),
      onSuccess: invalidate,
    }),
    deleteClassroom: useMutation({
      mutationFn: (id: string) => academicsApi.deleteClassroom(id),
      onSuccess: invalidate,
    }),
  }
}
