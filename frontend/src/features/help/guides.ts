import type { UserRole } from '../../types/auth'
import { CASHIER_GUIDES } from './content/cashier'
import { DIRECTION_GUIDES } from './content/direction'
import { PARENT_GUIDES } from './content/parent'
import { TEACHER_GUIDES } from './content/teacher'
import type { Chapter, Guide } from './types'

/** Chacun ne voit que les guides du rôle ouvert. L'équipe EduManage aide les directions. */
export const GUIDES_BY_ROLE: Record<UserRole, Chapter[]> = {
  SUPER_ADMIN: DIRECTION_GUIDES,
  SCHOOL_ADMIN: DIRECTION_GUIDES,
  TEACHER: TEACHER_GUIDES,
  CASHIER: CASHIER_GUIDES,
  PARENT: PARENT_GUIDES,
}

export const allGuides = (chapters: Chapter[]): Guide[] => chapters.flatMap(({ guides }) => guides)

export const stepCount = ({ steps }: Guide): string =>
  `${steps.length} étape${steps.length > 1 ? 's' : ''}`

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/’/g, "'")
    .toLowerCase()

/** Tous les mots cherchés doivent être dans le guide, sans tenir compte des accents. */
export function searchGuides(chapters: Chapter[], search: string): Chapter[] {
  const words = plain(search).split(/\s+/).filter(Boolean)
  if (words.length === 0) return chapters
  return chapters
    .map((chapter) => ({
      ...chapter,
      guides: chapter.guides.filter((guide) => {
        const text = plain(
          [guide.title, guide.subtitle, ...guide.steps.flatMap((s) => [s.title, s.text])].join(' '),
        )
        return words.every((word) => text.includes(word))
      }),
    }))
    .filter(({ guides }) => guides.length > 0)
}
