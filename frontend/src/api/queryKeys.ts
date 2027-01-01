function tenantScope(schoolId: string | null | undefined): string {
  return schoolId ?? 'no-school'
}

export const queryKeys = {
  dashboards: {
    platform: () => ['dashboards', 'platform'] as const,
    admin: (schoolId: string | null | undefined, yearId?: string) =>
      ['school', tenantScope(schoolId), 'dashboards', 'admin', yearId ?? 'active'] as const,
    teacher: (schoolId: string | null | undefined) =>
      ['school', tenantScope(schoolId), 'dashboards', 'teacher'] as const,
  },
  auth: {
    me: () => ['auth', 'me'] as const,
  },
  schools: {
    all: (params?: Record<string, unknown>) => ['schools', params ?? {}] as const,
    detail: (schoolId: string) => ['schools', schoolId] as const,
  },
  schoolSettings: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'settings'] as const,
  schoolImages: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'images'] as const,
  documentTemplates: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'document-templates'] as const,
  timetable: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'timetable'] as const,
  attendance: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'attendance'] as const,
  yearPlans: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'year-plans'] as const,
  honorRolls: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'honor-rolls'] as const,
  schoolNotices: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'notices'] as const,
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
  salaries: {
    teachers: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'salaries', 'teachers', params ?? {}] as const,
    payments: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'salaries', 'payments', params ?? {}] as const,
    own: (schoolId: string | null | undefined) =>
      ['school', tenantScope(schoolId), 'salaries', 'own'] as const,
    /** Heures, retenues et montant à payer : relus après chaque versement. */
    payroll: (schoolId: string | null | undefined, part: string, params: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'salaries', 'payroll', part, params] as const,
  },
  reports: {
    recovery: (schoolId: string | null | undefined, yearId?: string | null) =>
      ['school', tenantScope(schoolId), 'reports', 'recovery', yearId ?? 'active'] as const,
    unpaid: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'reports', 'unpaid', params ?? {}] as const,
    balance: (schoolId: string | null | undefined, params?: Record<string, unknown>) =>
      ['school', tenantScope(schoolId), 'reports', 'balance', params ?? {}] as const,
  },
  support: {
    all: (schoolId: string | null | undefined, side: string) =>
      ['school', tenantScope(schoolId), 'support', side] as const,
    list: (
      schoolId: string | null | undefined,
      side: string,
      params: Record<string, unknown>,
    ) => ['school', tenantScope(schoolId), 'support', side, 'list', params] as const,
    thread: (schoolId: string | null | undefined, side: string, requestId: string) =>
      ['school', tenantScope(schoolId), 'support', side, 'thread', requestId] as const,
  },
  parent: {
    children: (schoolId: string | null | undefined) =>
      ['school', tenantScope(schoolId), 'parent', 'children'] as const,
    overview: (
      schoolId: string | null | undefined,
      studentId: string,
      sequenceId?: string | null,
    ) =>
      ['school', tenantScope(schoolId), 'parent', 'overview', studentId, sequenceId ?? 'default'] as const,
    results: (
      schoolId: string | null | undefined,
      studentId: string,
      sequenceId?: string | null,
    ) =>
      ['school', tenantScope(schoolId), 'parent', 'results', studentId, sequenceId ?? 'default'] as const,
    notifications: (schoolId: string | null | undefined, filter?: string) =>
      ['school', tenantScope(schoolId), 'parent', 'notifications', filter ?? 'all'] as const,
    schools: (schoolId: string | null | undefined) =>
      ['school', tenantScope(schoolId), 'parent', 'schools'] as const,
    all: (schoolId: string | null | undefined) =>
      ['school', tenantScope(schoolId), 'parent'] as const,
    profile: (schoolId: string | null | undefined) =>
      ['school', tenantScope(schoolId), 'parent', 'profile'] as const,
    consents: (userId: string | null | undefined) => ['parent-consents', userId ?? 'none'] as const,
  },
  publisher: () => ['publisher'] as const,
  licences: () => ['licences'] as const,
  spaces: (userId: string | null | undefined) => ['spaces', userId ?? 'none'] as const,
  teacherSchools: (schoolId: string | null | undefined) =>
    ['school', tenantScope(schoolId), 'teacher-schools'] as const,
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
