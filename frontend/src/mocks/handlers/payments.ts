import { tuitionHandlers } from './payments/tuitions'
import { paymentLedgerHandlers } from './payments/ledger'
import { paymentRecordingHandlers } from './payments/recording'

export const paymentHandlers = [
  ...tuitionHandlers,
  ...paymentLedgerHandlers,
  ...paymentRecordingHandlers,
]

export {
  getGuardianChildStudentIds,
  serializePayment,
  resolveSchoolYearId,
  computeStudentTuition,
} from './payments/helpers'
