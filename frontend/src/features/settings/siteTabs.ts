export type SiteTab = 'licences' | 'publisher'

/** Réservés au super administrateur : ils ne dépendent d'aucune école. */
export const SITE_TABS: { id: SiteTab; label: string }[] = [
  { id: 'licences', label: 'Licences' },
  { id: 'publisher', label: 'Éditeur du site' },
]
