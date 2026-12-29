import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { useSchoolImagesQuery } from '../settings/schoolImagesHooks'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import type { SheetContent } from './DocumentSheet'

/** Ce que l'école imprime sur tous ses documents. */
export function useSchoolContent(): SheetContent {
  const settings = useSchoolSettingsQuery().data
  const images = useSchoolImagesQuery().data
  const logo = useProtectedImage(images?.logo_allowed ? images.logo_url : null)
  const signature = useProtectedImage(images?.signature_url)
  const stamp = useProtectedImage(images?.stamp_url)
  return {
    texts: {
      school_name: settings?.name ?? '',
      school_contact:
        [settings?.address, settings?.phone].filter(Boolean).join(' · ') || (settings?.city ?? ''),
      head_name: settings?.head_name ?? '',
    },
    images: { logo, signature, stamp },
  }
}
