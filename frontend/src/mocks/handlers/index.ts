import { academicsHandlers } from './academics'
import { authHandlers } from './auth'

export const handlers = [...authHandlers, ...academicsHandlers]
