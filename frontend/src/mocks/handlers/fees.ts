import { feeConfigHandlers } from './fees/configs'
import { feeCopyHandlers } from './fees/copy'

export const feesHandlers = [...feeConfigHandlers, ...feeCopyHandlers]
