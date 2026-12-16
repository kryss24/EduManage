import type {
  AccessLevel,
  AuthSchool,
  AuthSession,
  FeatureKey,
  PermissionsMap,
  UserRole,
} from '../types/auth'

const ACCESS_RANK: Record<AccessLevel, number> = {
  '-': 0,
  L: 1,
  E: 2,
  A: 3,
}

export function hasFeatureAccess(
  permissions: PermissionsMap | null | undefined,
  feature: FeatureKey,
  minLevel: Exclude<AccessLevel, '-'> = 'L',
): boolean {
  if (!permissions) return false
  const current = permissions[feature] ?? '-'
  return ACCESS_RANK[current] >= ACCESS_RANK[minLevel]
}

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super administrateur',
  SCHOOL_ADMIN: "Administrateur d'école",
  TEACHER: 'Enseignant',
  PARENT: 'Parent',
  CASHIER: 'Caissier',
}

/**
 * Matrice de permissions temporaire pour le mode démo SCRUM-6 (miroir de docs/securite.md).
 * Sera remplacée par la réponse réelle de GET /api/auth/me/ dans F1.
 */
export const DEMO_PERMISSIONS_BY_ROLE: Record<UserRole, PermissionsMap> = {
  SUPER_ADMIN: {
    tenants: 'A',
    school_settings: 'A',
    classrooms: 'A',
    students: 'A',
    teachers: 'A',
    grades: 'A',
    report_cards: 'A',
    tuition_payments: 'A',
    teacher_salaries: 'A',
    financial_reports: 'A',
    communications: 'A',
  },
  SCHOOL_ADMIN: {
    tenants: '-',
    school_settings: 'A',
    classrooms: 'A',
    students: 'A',
    teachers: 'A',
    grades: 'A',
    report_cards: 'A',
    tuition_payments: 'A',
    teacher_salaries: 'A',
    financial_reports: 'A',
    communications: 'A',
  },
  TEACHER: {
    tenants: '-',
    school_settings: '-',
    classrooms: 'L',
    students: 'L',
    teachers: 'L',
    grades: 'E',
    report_cards: 'L',
    tuition_payments: '-',
    teacher_salaries: '-',
    financial_reports: '-',
    communications: 'E',
  },
  PARENT: {
    tenants: '-',
    school_settings: '-',
    classrooms: '-',
    students: 'L',
    teachers: '-',
    grades: '-',
    report_cards: 'L',
    tuition_payments: 'L',
    teacher_salaries: '-',
    financial_reports: '-',
    communications: 'L',
  },
  CASHIER: {
    tenants: '-',
    school_settings: '-',
    classrooms: '-',
    students: '-',
    teachers: '-',
    grades: '-',
    report_cards: '-',
    tuition_payments: 'E',
    teacher_salaries: 'E',
    financial_reports: 'L',
    communications: '-',
  },
}

const DEMO_SCHOOL: AuthSchool = {
  id: 'f54bd3c0-f39c-4b70-8a8c-ca439358ee31',
  name: '[DEMO] École Les Palmiers',
  currency: 'XAF',
  timezone: 'Africa/Douala',
}

export const DEMO_SESSIONS: Record<UserRole, AuthSession> = {
  SUPER_ADMIN: {
    user: {
      id: '10000000-0000-0000-0000-000000000001',
      email: 'superadmin@edumanage.test',
      first_name: 'Claire',
      last_name: 'Ngo',
      role: 'SUPER_ADMIN',
    },
    school: null,
    permissions: DEMO_PERMISSIONS_BY_ROLE.SUPER_ADMIN,
  },
  SCHOOL_ADMIN: {
    user: {
      id: '10000000-0000-0000-0000-000000000002',
      email: 'admin@ecole-demo.test',
      first_name: 'Paul',
      last_name: 'Mbarga',
      role: 'SCHOOL_ADMIN',
    },
    school: DEMO_SCHOOL,
    permissions: DEMO_PERMISSIONS_BY_ROLE.SCHOOL_ADMIN,
  },
  TEACHER: {
    user: {
      id: '10000000-0000-0000-0000-000000000003',
      email: 'enseignant@ecole-demo.test',
      first_name: 'Aline',
      last_name: 'Fouda',
      role: 'TEACHER',
    },
    school: DEMO_SCHOOL,
    permissions: DEMO_PERMISSIONS_BY_ROLE.TEACHER,
  },
  PARENT: {
    user: {
      id: '10000000-0000-0000-0000-000000000004',
      email: 'parent@ecole-demo.test',
      first_name: 'Samuel',
      last_name: 'Tchoupo',
      role: 'PARENT',
    },
    school: DEMO_SCHOOL,
    permissions: DEMO_PERMISSIONS_BY_ROLE.PARENT,
  },
  CASHIER: {
    user: {
      id: '10000000-0000-0000-0000-000000000005',
      email: 'caissier@ecole-demo.test',
      first_name: 'Nadine',
      last_name: 'Biya',
      role: 'CASHIER',
    },
    school: DEMO_SCHOOL,
    permissions: DEMO_PERMISSIONS_BY_ROLE.CASHIER,
  },
}
