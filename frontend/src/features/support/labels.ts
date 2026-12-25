import type { SupportSide } from '../../api/resources/support'
import type { SupportRequestDto } from '../../api/types/support'
import type { StatusTone } from '../../components/ui'

const format = (options: Intl.DateTimeFormatOptions) => (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', options)

export const formatShortDay = format({ day: 'numeric', month: 'short' })
export const formatDay = format({ day: 'numeric', month: 'long' })
export const formatMoment = (iso: string) =>
  `${formatDay(iso)}, ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`

/** Statut vu par le parent : ce qu'il reste à faire, et par qui. */
export function parentStatus(request: SupportRequestDto): { label: string; tone: StatusTone } {
  if (request.status === 'RESOLVED') return { label: 'Réglée', tone: 'success' }
  if (request.status === 'WAITING_PARENT') {
    return { label: 'En attente de votre réponse', tone: 'warning' }
  }
  return {
    label: request.parent_satisfied_at
      ? 'En attente de l’accord de l’école'
      : 'En attente de l’école',
    tone: 'info',
  }
}

export const satisfiedAt = (request: SupportRequestDto, side: SupportSide) =>
  side === 'school' ? request.school_satisfied_at : request.parent_satisfied_at
