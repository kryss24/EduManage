import type { SequencePeriodInput } from '../../api/generated/schema'

export const EMPTY_PERIODS: SequencePeriodInput[] = Array.from({ length: 6 }, () => ({
  start_date: '',
  end_date: '',
}))
