import { OpenFromAlert } from './OpenFromAlert'
import { UpdatePrompt } from './UpdatePrompt'

/** Ce que le service worker signale à l'application ouverte. */
export function AppSignals() {
  return (
    <>
      <UpdatePrompt />
      <OpenFromAlert />
    </>
  )
}
