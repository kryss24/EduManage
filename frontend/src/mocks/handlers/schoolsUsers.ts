import { schoolHandlers } from './schoolsUsers/schools'
import { userHandlers } from './schoolsUsers/users'

export const schoolsUsersHandlers = [...schoolHandlers, ...userHandlers]
