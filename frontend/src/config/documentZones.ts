import type {
  DocumentKind,
  MarkColumnKey,
  TemplateSide,
  ZoneKey,
} from '../api/types/documentTemplates'

/** Emplacement proposé, sur une page A4 (en largeur pour le tableau d'honneur) ou une carte. */
interface Place {
  x: number
  y: number
  width: number
  height: number
  size: number
  side?: TemplateSide
}

export interface ZoneInfo {
  key: ZoneKey
  label: string
  places: Partial<Record<DocumentKind, Place>>
}

const at = (x: number, y: number, width: number, height: number, size = 11): Place => ({
  x,
  y,
  width,
  height,
  size,
})

/** Même liste que `ZoneKey` dans `backend/apps/reports/zones.py`. */
export const ZONE_GROUPS: readonly { label: string; zones: readonly ZoneInfo[] }[] = [
  {
    label: 'Élève',
    zones: [
      {
        key: 'student_name',
        label: 'Nom et prénom',
        places: {
          honor_roll: at(60, 95, 177, 18, 30),
          report_card: at(15, 55, 90, 9, 14),
          student_card: at(32, 16, 49, 7, 11),
        },
      },
      {
        key: 'matricule',
        label: 'Matricule',
        places: {
          honor_roll: at(60, 116, 60, 8, 12),
          report_card: at(15, 66, 45, 7),
          student_card: at(32, 40, 45, 5, 9),
        },
      },
      {
        key: 'classroom',
        label: 'Classe',
        places: {
          honor_roll: at(125, 116, 60, 8, 14),
          report_card: at(65, 66, 40, 7),
          student_card: at(32, 25, 45, 5, 9),
        },
      },
      {
        key: 'birth_date',
        label: 'Date de naissance',
        places: { student_card: at(32, 32, 45, 5, 9) },
      },
      {
        key: 'photo',
        label: 'Photo',
        places: {
          honor_roll: at(22, 88, 34, 44),
          report_card: at(165, 52, 30, 37),
          student_card: at(4, 17, 24, 31),
        },
      },
      {
        key: 'qr_code',
        label: 'QR de l’élève',
        places: { student_card: at(62, 25.5, 21, 21) },
      },
    ],
  },
  {
    label: 'Résultats',
    zones: [
      {
        key: 'marks',
        label: 'Tableau des notes',
        places: { report_card: at(15, 98, 180, 100, 10) },
      },
      {
        key: 'average',
        label: 'Moyenne',
        places: {
          honor_roll: at(60, 130, 60, 10, 16),
          report_card: at(145, 205, 50, 10, 14),
        },
      },
      {
        key: 'rank',
        label: 'Rang',
        places: {
          honor_roll: at(125, 130, 60, 10, 14),
          report_card: at(15, 205, 45, 8),
        },
      },
      {
        key: 'appreciation',
        label: 'Appréciation',
        places: { report_card: at(65, 205, 70, 8) },
      },
      {
        key: 'absence_hours',
        label: 'Heures d’absence',
        places: { report_card: at(15, 217, 45, 8) },
      },
      {
        key: 'unjustified_hours',
        label: 'Heures non justifiées',
        places: { report_card: at(65, 217, 45, 8) },
      },
      {
        key: 'late_count',
        label: 'Retards',
        places: { report_card: at(115, 217, 25, 8) },
      },
    ],
  },
  {
    label: 'École',
    zones: [
      {
        key: 'school_name',
        label: 'Nom de l’école',
        places: {
          honor_roll: at(60, 22, 177, 12, 18),
          report_card: at(45, 12, 150, 11, 16),
          student_card: at(15, 4, 46, 7, 9),
        },
      },
      {
        key: 'school_contact',
        label: 'Adresse et téléphone',
        places: { student_card: at(5, 48, 75, 5, 7) },
      },
      {
        key: 'logo',
        label: 'Logo',
        places: {
          honor_roll: at(22, 18, 28, 21),
          report_card: at(15, 12, 25, 25),
          student_card: at(4, 3, 9, 9),
        },
      },
      {
        key: 'year',
        label: 'Année scolaire',
        places: {
          honor_roll: at(215, 23, 60, 9, 12),
          report_card: at(45, 25, 70, 7),
          student_card: at(62, 4, 20, 7, 7),
        },
      },
      {
        key: 'period',
        label: 'Période',
        places: { report_card: at(15, 43, 90, 8), honor_roll: at(190, 130, 60, 10, 14) },
      },
      {
        key: 'issued_on',
        label: 'Lieu et date',
        places: { honor_roll: at(22, 176, 75, 9, 11) },
      },
    ],
  },
  {
    label: 'Signatures',
    zones: [
      {
        key: 'head_signature',
        label: 'Direction',
        places: {
          report_card: at(130, 230, 65, 38),
          student_card: at(50, 36, 32, 15, 7),
          honor_roll: at(207, 160, 56, 35, 10),
        },
      },
      {
        key: 'teacher_signature',
        label: 'Enseignant',
        places: { report_card: at(15, 240, 65, 8), honor_roll: at(115, 176, 70, 9) },
      },
    ],
  },
]

/** Efface une partie du document sans rien écrire : peut être posé plusieurs fois. */
export const MASK: ZoneInfo = {
  key: 'mask',
  label: 'Cache',
  places: {
    report_card: at(60, 130, 60, 12),
    student_card: at(30, 22, 25, 7),
    honor_roll: at(110, 95, 80, 18),
  },
}

const ALL_ZONES = [...ZONE_GROUPS.flatMap((group) => group.zones), MASK]

export const zoneInfo = (key: ZoneKey): ZoneInfo => ALL_ZONES.find((zone) => zone.key === key)!

export const zoneGroupsOf = (kind: DocumentKind) =>
  ZONE_GROUPS.map((group) => ({
    label: group.label,
    zones: group.zones.filter((zone) => zone.places[kind]),
  })).filter((group) => group.zones.length > 0)

/** À placer avant de pouvoir utiliser le modèle. */
export const REQUIRED_ZONES: Record<DocumentKind, readonly ZoneKey[]> = {
  report_card: ['student_name', 'classroom', 'period', 'marks', 'average'],
  student_card: ['student_name', 'matricule', 'photo'],
  honor_roll: ['student_name', 'period'],
}

export const MARK_COLUMNS: readonly {
  key: MarkColumnKey
  label: string
  /** Titre imprimé en haut de la colonne */
  title: string
  width: number
}[] = [
  { key: 'subject', label: 'Matière', title: 'Matière', width: 60 },
  { key: 'teacher', label: 'Enseignant', title: 'Enseignant', width: 40 },
  { key: 'value', label: 'Note', title: 'Note', width: 25 },
  { key: 'coefficient', label: 'Coefficient', title: 'Coef.', width: 25 },
  { key: 'points', label: 'Points', title: 'Points', width: 25 },
  { key: 'class_average', label: 'Moyenne de la classe', title: 'Moy. classe', width: 30 },
  { key: 'appreciation', label: 'Appréciation', title: 'Appréciation', width: 70 },
]

export const KIND_LABELS: Record<DocumentKind, string> = {
  report_card: 'Bulletin',
  student_card: 'Carte d’élève',
  honor_roll: 'Tableau d’honneur',
}

export const SIDE_LABELS: Record<TemplateSide, string> = { front: 'Recto', back: 'Verso' }
