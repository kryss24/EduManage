import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getHumanErrorMessage } from '../../api/errors'
import { ApiError } from '../../api/client'
import { queryKeys } from '../../api/queryKeys'
import {
  addAlertDevice,
  getAlerts,
  removeAlertDevice,
  setAlertDiscreet,
  testAlertDevice,
} from '../../api/resources/alerts'
import { useAuth } from '../../auth'
import {
  AlertsRefusedError,
  startPhoneAlerts,
  stopPhoneAlerts,
  thisPhone,
} from '../../pwa/phoneAlerts'

/** Téléphones alertés du parent, dont celui-ci s'il l'est. */
export function useAlerts() {
  const { effectiveSchoolId } = useAuth()
  const queryKey = [...queryKeys.parent.all(effectiveSchoolId), 'alerts']
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const [alerts, here] = await Promise.all([getAlerts(), thisPhone()])
      return {
        publicKey: alerts.public_key,
        phone: alerts.devices.find(({ fingerprint }) => fingerprint === here) ?? null,
        others: alerts.devices.filter(({ fingerprint }) => fingerprint !== here),
      }
    },
  })
  const onSettled = () => queryClient.invalidateQueries({ queryKey })

  const start = useMutation({
    mutationFn: async (publicKey: string) => addAlertDevice(await startPhoneAlerts(publicKey)),
    onSettled,
  })
  const stop = useMutation({
    mutationFn: async (id: string) => {
      await removeAlertDevice(id)
      await stopPhoneAlerts()
    },
    onSettled,
  })
  const remove = useMutation({ mutationFn: removeAlertDevice, onSettled })
  const setDiscreet = useMutation({ mutationFn: setAlertDiscreet, onSettled })
  const test = useMutation({ mutationFn: testAlertDevice })
  return { query, start, stop, remove, setDiscreet, test }
}

/** Le navigateur refuse avec ses propres messages, en anglais : ils ne sont pas montrés. */
export function alertErrorMessage(error: unknown): string {
  if (error instanceof AlertsRefusedError) {
    return 'Les alertes sont bloquées sur cet appareil. Autorisez les notifications d’EduManage dans ses réglages, puis réessayez.'
  }
  return error instanceof ApiError
    ? getHumanErrorMessage(error)
    : 'Les alertes n’ont pas pu être activées sur cet appareil. Réessayez avec une bonne connexion.'
}
