function tenantScope(schoolId: string | null | undefined): string {
  return schoolId ?? 'no-school'
}

export const queryKeys = {
  auth: {
    me: () => ['auth', 'me'] as const,
  },
  schools: {
    all: (params?: Record<string, unknown>) => ['schools', params ?? {}] as const,
    detail: (schoolId: string) => ['schools', schoolId] as const,
  },
  users: {
    all: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'users', params ?? {}] as const,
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
    classroomTeachers: (schoolId: string | null | undefined, classroomId: string) =>
      ['school', tenantScope(schoolId), 'academics', 'classrooms', classroomId, 'teachers'] as const,
  },
  students: {
    all: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'students', params ?? {}] as const,
    detail: (schoolId: string | null | undefined, studentId: string) =>
      ['school', tenantScope(schoolId), 'students', studentId] as const,
    guardians: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'guardians', params ?? {}] as const,
  },
  teachers: {
    all: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'teachers', params ?? {}] as const,
    detail: (schoolId: string | null | undefined, teacherId: string) =>
      ['school', tenantScope(schoolId), 'teachers', teacherId] as const,
  },
  subjects: {
    all: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'subjects', params ?? {}] as const,
  },
  fees: {
    overview: (schoolId: string | null | undefined, yearId?: string | null) =>
      ['school', tenantScope(schoolId), 'fees', 'overview', yearId ?? 'active'] as const,
    configs: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'fees', 'configs', params ?? {}] as const,
  },
  payments: {
    summary: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'payments', 'summary', params ?? {}] as const,
    list: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'payments', 'list', params ?? {}] as const,
    students: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'payments', 'students', params ?? {}] as const,
    studentStatus: (
      schoolId: string | null | undefined,
      studentId: string,
      yearId?: string | null,
    ) =>
      [
        'school',
        tenantScope(schoolId),
        'payments',
        'student-status',
        studentId,
        yearId ?? 'active',
      ] as const,
    detail: (schoolId: string | null | undefined, paymentId: string) =>
      ['school', tenantScope(schoolId), 'payments', 'detail', paymentId] as const,
  },
  grades: {
    statuses: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'grades', 'statuses', params ?? {}] as const,
    grid: (schoolId: string | null | undefined, subjectId: string, sequenceId: string) =>
      ['school', tenantScope(schoolId), 'grades', 'grid', subjectId, sequenceId] as const,
    records: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'grades', 'records', params ?? {}] as const,
    student: (
      schoolId: string | null | undefined,
      studentId: string,
      params?: Record<string, unknown>,
    ) => ['school', tenantScope(schoolId), 'grades', 'student', studentId, params ?? {}] as const,
    classroomSummary: (
      schoolId: string | null | undefined,
      classroomId: string,
      sequenceId?: string | null,
    ) =>
      [
        'school',
        tenantScope(schoolId),
        'grades',
        'classroom-summary',
        classroomId,
        sequenceId ?? 'current',
      ] as const,
    workflow: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'grades', 'workflow', params ?? {}] as const,
    workflowDetail: (
      schoolId: string | null | undefined,
      classroomId: string,
      sequenceId: string,
    ) =>
      [
        'school',
        tenantScope(schoolId),
        'grades',
        'workflow-detail',
        classroomId,
        sequenceId,
      ] as const,
  },
}
