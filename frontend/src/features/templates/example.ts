import type { SheetContent } from './DocumentSheet'

const MARKS = [
  ['Mathématiques', '4', '15,50', '62,00', 'Bien'],
  ['Français', '4', '13,00', '52,00', 'Assez bien'],
  ['Anglais', '3', '16,25', '48,75', 'Très bien'],
  ['Sciences', '2', '12,75', '25,50', 'Assez bien'],
  ['Histoire et géographie', '2', '11,50', '23,00', 'Passable'],
  ['Éducation civique', '1', '17,00', '17,00', 'Très bien'],
] as const

const PORTRAIT = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300" preserveAspectRatio="xMidYMid slice"><path d="M0 0h240v300H0z" fill="#eef3fa"/><g fill="#a9b8cf"><ellipse cx="120" cy="108" rx="45" ry="52"/><ellipse cx="120" cy="302" rx="95" ry="117"/></g></svg>',
)}`

/** Code sans carte derrière lui */
export const SAMPLE_CODE = 'E0E0E0E0E0E04E0E8E0EE0E0E0E0E0E0'

/** Élève fictif, le même que dans l'exemple en PDF. */
export const EXAMPLE_PUPIL: SheetContent = {
  texts: {
    student_name: 'Awa EXEMPLE',
    matricule: 'EX-2026-0001',
    classroom: 'CM2 A',
    birth_date: '14/03/2016',
    average: '14,42 / 20',
    rank: '2e sur 30',
    appreciation: 'Bien',
    absence_hours: '5 h',
    unjustified_hours: '2 h',
    late_count: '1',
    year: '2026-2027',
    period: 'Trimestre 1, séquence 1',
    teacher_signature: 'M. Exemple',
    qr_code: SAMPLE_CODE,
  },
  images: { photo: PORTRAIT },
  marks: MARKS.map(([subject, coefficient, value, points, appreciation]) => ({
    subject,
    teacher: 'M. Exemple',
    coefficient,
    value,
    points,
    class_average: '12,40',
    appreciation,
  })),
}

/** Ce qui change sur un tableau d'honneur */
export const EXAMPLE_HONOR: SheetContent['texts'] = {
  average: '16,40 / 20',
  period: 'Trimestre 1',
  issued_on: 'Douala, le 12/01/2027',
}
