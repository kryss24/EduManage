export const LEGAL_PAGES = [
  { to: '/confidentialite', label: 'Confidentialité' },
  { to: '/cookies', label: 'Cookies' },
  { to: '/conditions-utilisation', label: 'Conditions d’utilisation' },
  { to: '/mentions-legales', label: 'Mentions légales' },
] as const

/** En tête de chaque document. Changer la date dès qu'un des textes change. */
export const LEGAL_VERSION = 'Version 1 - Mise à jour le 1er janvier 2027'
