import type { AlertDeviceDto } from '../../api/types/alerts'
import type { FindingDetailDto } from '../../api/types/checks'
import type { ParentNotificationCategory } from '../../api/types/parent'
import { deterministicUuid } from './constants'

export type MockAlertDevice = AlertDeviceDto & { user: string }

/** Constat traité à la main, tel qu'il était à ce moment. */
export interface MockClosedFinding {
  school: string
  finding: FindingDetailDto
  outcome: Pick<FindingDetailDto, 'comment' | 'closed_at' | 'closed_by'>
}

export interface MockParentNotificationRecord {
  id: string
  school: string
  parent_user: string
  student_id: string | null
  title: string
  message: string
  category: ParentNotificationCategory
  link?: string
  /** Alerte d'absence : jour, demi-journée, élève et état annoncé */
  event?: string
  is_read: boolean
  created_at: string
}

/** Le parent de démonstration a déjà un autre téléphone. */
export const seedAlertDevices = (user: string): MockAlertDevice[] => [
  {
    id: deterministicUuid('b8000000', 1),
    user,
    name: 'Téléphone Android',
    fingerprint: 'autre-telephone',
    discreet: false,
    created_at: '2027-01-04T08:00:00',
  },
]
