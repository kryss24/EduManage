import type {
  DocumentKind,
  MarkColumnKey,
  TemplateSide,
  ZoneKey,
} from '../api/types/documentTemplates'

/** Emplacement proposé, sur une page A4 en hauteur ou une carte en largeur. */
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
        places: { report_card: at(15, 55, 90, 9, 14), student_card: at(32, 16, 49, 7, 11) },
      },
      {
        key: 'matricule',
        label: 'Matricule',
        places: { report_card: at(15, 66, 45, 7), student_card: at(32, 40, 45, 5, 9) },
      },
      {
        key: 'classroom',
        label: 'Classe',
        places: { report_card: at(65, 66, 40, 7), student_card: at(32, 25, 45, 5, 9) },
      },
      {
        key: 'birth_date',
        label: 'Date de naissance',
        places: { student_card: at(32, 32, 45, 5, 9) },
      },
      {
        key: 'photo',
        label: 'Photo',
        places: { report_card: at(165, 52, 30, 37), student_card: at(4, 17, 24, 31) },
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
      { key: 'average', label: 'Moyenne', places: { report_card: at(145, 205, 50, 10, 14) } },
      { key: 'rank', label: 'Rang', places: { report_card: at(15, 205, 45, 8) } },
      {
        key: 'appreciation',
        label: 'Appréciation',
        places: { report_card: at(65, 205, 70, 8) },
      },
    ],
  },
  {
    label: 'École',
    zones: [
      {
        key: 'school_name',
        label: 'Nom de l’école',
        places: { report_card: at(45, 12, 150, 11, 16), student_card: at(15, 4, 46, 7, 9) },
      },
      {
        key: 'school_contact',
        label: 'Adresse et téléphone',
        places: { student_card: at(5, 48, 75, 5, 7) },
      },
      {
        key: 'logo',
        label: 'Logo',
        places: { report_card: at(15, 12, 25, 25), student_card: at(4, 3, 9, 9) },
      },
      {
        key: 'year',
        label: 'Année scolaire',
        places: { report_card: at(45, 25, 70, 7), student_card: at(62, 4, 20, 7, 7) },
      },
      { key: 'period', label: 'Période', places: { report_card: at(15, 43, 90, 8) } },
    ],
  },
  {
    label: 'Signatures',
    zones: [
      {
        key: 'head_signature',
        label: 'Direction',
        places: { report_card: at(130, 230, 65, 38), student_card: at(50, 36, 32, 15, 7) },
      },
      { key: 'teacher_signature', label: 'Enseignant', places: { report_card: at(15, 240, 65, 8) } },
    ],
  },
]

/** Efface une partie du document sans rien écrire : peut être posé plusieurs fois. */
export const MASK: ZoneInfo = {
  key: 'mask',
  label: 'Cache',
  places: { report_card: at(60, 130, 60, 12), student_card: at(30, 22, 25, 7) },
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
}

export const SIDE_LABELS: Record<TemplateSide, string> = { front: 'Recto', back: 'Verso' }
