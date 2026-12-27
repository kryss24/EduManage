/** Éditeur du site : affiché dans les documents légaux. Vide : pas encore renseigné. */
export interface PublisherValues {
  name: string
  legal_form: string
  address: string
  city: string
  country: string
  trade_register: string
  tax_id: string
  publication_director: string
  contact_email: string
  phone: string
  /** Nom et adresse de l'hébergeur. */
  host: string
}

export interface PublisherDto extends PublisherValues {
  updated_at: string | null
}

export type PublisherInput = Partial<PublisherValues>

export type PhotoConsent = 'ALLOWED' | 'REFUSED'

/** Un choix par enfant : refuser pour l'un ne change rien pour les autres. */
export interface ChildPhotoConsentDto {
  student_id: string
  first_name: string
  /** `null` tant que ce parent n'a pas répondu pour cet enfant. */
  photo_consent: PhotoConsent | null
}

export type PhotoChoices = Record<string, PhotoConsent>

export interface ParentConsentsDto {
  /** Version en vigueur des conditions d'utilisation. */
  terms_version: string
  /** Dernière version acceptée ; `null` avant la première connexion. */
  accepted_version: string | null
  accepted_at: string | null
  children: ChildPhotoConsentDto[]
}

export interface ParentConsentsInput {
  accepted_version?: string
  /** Identifiant de l'élève et choix du parent. */
  photo_consents?: PhotoChoices
}
