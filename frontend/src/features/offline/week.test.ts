import type { OfflineWeekDto } from '../../api/types/badges'
import type { AuthSession } from '../../types/auth'
import { loadOfflineSession, purgeOfflineData } from './db'
import { keepWeek, loadWeek } from './week'

const session = { user: { id: 'u1' }, school: { id: 's1' } } as unknown as AuthSession
const week = { server_time: new Date().toISOString(), classrooms: [] } as unknown as OfflineWeekDto

it('n’écrit rien après une déconnexion survenue pendant l’enregistrement', async () => {
  const keeping = keepWeek(week, session)
  await Promise.all([keeping, purgeOfflineData('u1')])
  expect(await loadWeek('u1', 's1')).toBeNull()
  expect(await loadOfflineSession()).toBeNull()

  await keepWeek(week, session)
  expect(await loadWeek('u1', 's1')).not.toBeNull()
  await purgeOfflineData('u1')
})
