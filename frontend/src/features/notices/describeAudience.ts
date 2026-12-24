import type { SchoolNoticeDto } from '../../api/types/schoolNotices'

export function describeAudience(notice: SchoolNoticeDto) {
  if (notice.student_name) return `Parents de ${notice.student_name}, ${notice.classroom_name}`
  return notice.classroom_name ? `Classe ${notice.classroom_name}` : 'Toute l’école'
}
