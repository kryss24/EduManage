function tenantScope(schoolId: string | null | undefined): string {
  return schoolId ?? 'no-school'
}

export const queryKeys = {
  auth: {
    me: () => ['auth', 'me'] as const,
  },
  academics: {
    context: (schoolId: string | null | undefined) =>
      ['school', tenantScope(schoolId), 'academics', 'context'] as const,
    years: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'academics', 'years', params ?? {}] as const,
    yearSequences: (schoolId: string | null | undefined, yearId: string) =>
      ['school', tenantScope(schoolId), 'academics', 'years', yearId, 'sequences'] as const,
    levels: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'academics', 'levels', params ?? {}] as const,
    classrooms: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'academics', 'classrooms', params ?? {}] as const,
    classroom: (schoolId: string | null | undefined, classroomId: string) =>
      ['school', tenantScope(schoolId), 'academics', 'classrooms', classroomId] as const,
  },
}
