import { useEffect, useState } from 'react'
import { apiDownload } from '../../api/client'

/**
 * Une photo d'élève n'a pas d'adresse publique : une balise <img> n'envoie pas le jeton.
 * L'image est donc téléchargée, puis affichée depuis la mémoire de la page.
 */
export function useProtectedImage(url: string | null | undefined): string | null {
  const isProtected = Boolean(url?.startsWith('/api/'))
  const [loaded, setLoaded] = useState<{ url: string; objectUrl: string } | null>(null)

  useEffect(() => {
    if (!url || !isProtected) return
    let objectUrl: string | null = null
    let isGone = false
    apiDownload(url.slice('/api'.length))
      .then(({ blob }) => {
        if (isGone) return
        objectUrl = URL.createObjectURL(blob)
        setLoaded({ url, objectUrl })
      })
      // Sans image, les initiales suffisent
      .catch(() => undefined)
    return () => {
      isGone = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, isProtected])

  if (!isProtected) return url ?? null
  return loaded && loaded.url === url ? loaded.objectUrl : null
}
