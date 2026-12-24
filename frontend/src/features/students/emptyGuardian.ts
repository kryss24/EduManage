import type { GuardianInput } from '../../api/types/students'

export const EMPTY_GUARDIAN: GuardianInput = {
  first_name: '',
  last_name: '',
  phone: '',
  email: '',
  relationship: 'FATHER',
}
