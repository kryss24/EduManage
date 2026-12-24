import { parentChildrenHandlers } from './parent/children'
import { parentMessageHandlers } from './parent/messages'

export const parentHandlers = [...parentChildrenHandlers, ...parentMessageHandlers]
