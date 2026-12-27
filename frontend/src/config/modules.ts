/**
 * Liste unique des modules vendus avec une licence.
 * Comptes, réglages et tableau de bord n'y sont pas : aucune école ne peut s'en passer.
 */
export const MODULE_GROUPS = [
  {
    label: 'Scolarité',
    modules: [
      { key: 'students', label: 'Élèves et classes' },
      { key: 'teachers', label: 'Enseignants et matières' },
      { key: 'grades', label: 'Saisie des notes' },
      { key: 'offline_grades', label: 'Notes sans réseau' },
      { key: 'report_cards', label: 'Bulletins' },
    ],
  },
  {
    label: 'Finance',
    modules: [
      { key: 'payments', label: 'Pension et reçus' },
      { key: 'salaries', label: 'Salaires' },
      { key: 'financial_reports', label: 'Rapports financiers' },
    ],
  },
  {
    label: 'Familles',
    modules: [
      { key: 'parent_space', label: 'Espace parent' },
      { key: 'notices', label: 'Mots aux parents' },
      { key: 'support_requests', label: 'Demandes des parents' },
    ],
  },
  {
    label: 'Documents de l’école',
    modules: [
      { key: 'school_logo', label: 'Logo de l’école' },
      { key: 'report_card_template', label: 'Bulletin personnalisé', soon: true },
      { key: 'student_cards', label: 'Cartes d’élève', soon: true },
      { key: 'honor_roll', label: 'Tableaux d’honneur', soon: true },
    ],
  },
] as const satisfies readonly {
  label: string
  modules: readonly { key: string; label: string; soon?: boolean }[]
}[]

export type ModuleKey = (typeof MODULE_GROUPS)[number]['modules'][number]['key']

interface ModuleInfo {
  key: ModuleKey
  label: string
  /** Prévu, pas encore dans l'application. */
  soon?: boolean
}

export const MODULES: readonly ModuleInfo[] = MODULE_GROUPS.flatMap(
  (group): readonly ModuleInfo[] => group.modules,
)

export const moduleInfo = (key: ModuleKey) => MODULES.find((item) => item.key === key)!
