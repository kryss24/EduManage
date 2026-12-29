import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { listAllStudents } from '../../api/resources/students'
import { useAuth } from '../../auth'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { useTemplatesQuery } from '../templates/hooks'
import type { CardDesign } from './StudentCard'
import { STANDARD_PAPER, STANDARD_ZONES } from './standardCard'

export function useClassroomStudentsQuery(classroom: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.students.all(effectiveSchoolId, { classroom, every: true }),
    queryFn: () => listAllStudents({ classroom, ordering: 'last_name' }),
    enabled: Boolean(effectiveSchoolId && classroom),
  })
}

/** Recto de la carte utilisée par l'école, et le modèle à modifier s'il y en a un. */
export function useCardDesign(): { design: CardDesign; templateId: string | null } {
  const template = useTemplatesQuery().data?.find(
    (item) => item.kind === 'student_card' && item.is_used,
  )
  const background = useProtectedImage(template?.pages.find((page) => page.side === 'front')?.url)
  if (!template) {
    const zones = STANDARD_ZONES.filter((zone) => zone.side === 'front')
    return { design: { paper: STANDARD_PAPER, zones, isStandard: true }, templateId: null }
  }
  const zones = template.zones.filter((zone) => zone.side === 'front')
  return { design: { paper: template, zones, background, isStandard: false }, templateId: template.id }
}
