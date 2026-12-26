import { parentChildrenHandlers } from './parent/children'
import { parentMessageHandlers } from './parent/messages'
import { parentSchoolHandlers } from './parent/schools'

export const parentHandlers = [
  ...parentChildrenHandlers,
  ...parentMessageHandlers,
  ...parentSchoolHandlers,
]
