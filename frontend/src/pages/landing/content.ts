export type RoleTabId = 'direction' | 'cashier' | 'teacher' | 'parent'

export interface RoleBook {
  id: RoleTabId
  label: string
  cover: string
  spine: string
  title: string
  points: readonly string[]
}

export const ROLE_BOOKS: readonly RoleBook[] = [
  {
    id: 'direction',
    label: 'Direction',
    cover: '#9e2a2b',
    spine: '#701a1b',
    title: 'La direction voit toute l’école d’un coup d’œil',
    points: [
      'Les notes à valider et les bulletins à publier',
      'La pension encaissée et les retards, classe par classe',
      'Les mots des enseignants, relus avant d’arriver aux parents',
    ],
  },
  {
    id: 'cashier',
    label: 'Caisse',
    cover: '#2d5a3c',
    spine: '#1c3b26',
    title: 'La caisse suit chaque tranche et remet les reçus',
    points: [
      'La pension par tranches, réglée en une ou plusieurs fois',
      'Un reçu à imprimer après chaque versement',
      'La liste des élèves à jour et de ce qu’il reste à payer',
    ],
  },
  {
    id: 'teacher',
    label: 'Enseignants',
    cover: '#0b4a9a',
    spine: '#032b61',
    title: 'Les enseignants saisissent leurs notes simplement',
    points: [
      'La grille de chaque classe, par matière et par séquence',
      'Un mot aux parents de la classe, ou à un seul parent',
      'L’envoi à la direction, qui valide',
    ],
  },
  {
    id: 'parent',
    label: 'Parents',
    cover: '#a85a14',
    spine: '#77400d',
    title: 'Les parents restent informés depuis leur téléphone',
    points: [
      'Les notes, la moyenne et le rang dès leur publication',
      'Les tranches de pension et tous les reçus',
      'Les mots de l’école, et une demande à lui envoyer si besoin',
    ],
  },
]

export const CONTENTS = [
  {
    title: 'Les élèves',
    text: 'Inscriptions, photos, tuteurs, et import de vos listes Excel.',
  },
  { title: 'Les notes', text: 'L’enseignant saisit, la direction valide puis publie.' },
  {
    title: 'Les bulletins',
    text: 'Moyennes et rangs calculés, bulletins prêts à imprimer.',
  },
  {
    title: 'La pension',
    text: 'Paiement par tranches, en plusieurs fois, avec un reçu à chaque versement.',
  },
  {
    title: 'Les salaires',
    text: 'Le versement de chaque mois, caché aux parents et aux collègues.',
  },
  { title: 'Les parents', text: 'Notes publiées, reçus et mots de l’école sur leur téléphone.' },
] as const

export const STEPS = [
  { title: 'Préparez l’année', text: 'Séquences, classes, matières et tranches de pension.' },
  { title: 'Importez vos listes', text: 'Élèves et enseignants depuis vos fichiers Excel.' },
  { title: 'Travaillez', text: 'Les notes, les paiements et les bulletins suivent.' },
] as const

export const QUESTIONS = [
  {
    question: 'Les parents voient-ils les notes avant la direction ?',
    answer: 'Non. Une note n’apparaît chez les parents qu’une fois publiée par la direction.',
  },
  {
    question: 'Peut-on payer la pension en plusieurs fois ?',
    answer: 'Oui. Une même tranche peut être réglée en plusieurs versements, chacun avec son reçu.',
  },
  {
    question: 'Peut-on saisir les notes sans connexion ?',
    answer:
      'Oui. Une grille préparée à l’avance se remplit sans connexion ; les notes partent dès qu’elle revient.',
  },
  {
    question: 'Mes données sont-elles séparées des autres écoles ?',
    answer:
      'Oui. Chaque école a son propre espace, réservé à son personnel et aux parents de ses élèves.',
  },
] as const
