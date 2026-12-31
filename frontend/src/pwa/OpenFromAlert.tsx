import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

/** Une alerte touchée quand l'application est déjà ouverte : elle change de page sans se recharger. */
export function OpenFromAlert() {
  const navigate = useNavigate()
  useEffect(() => {
    const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
    const open = ({ data }: MessageEvent<{ type?: string; url?: string } | null>) => {
      if (data?.type === 'OPEN_PAGE' && data.url?.startsWith('/')) void navigate(data.url)
    }
    container?.addEventListener('message', open)
    return () => container?.removeEventListener('message', open)
  }, [navigate])
  return null
}
