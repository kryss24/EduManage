/** Téléphone (ou ordinateur) alerté (docs/api-contracts/alerts.md). */
export interface AlertDeviceDto {
  id: string
  /** « Téléphone Android » */
  name: string
  /** SHA-256 de l'adresse d'envoi : l'appareil s'y reconnaît */
  fingerprint: string
  /** N'affiche ni l'enfant ni le message sur l'écran verrouillé */
  discreet: boolean
  created_at: string
}

export interface AlertsDto {
  /** `null` : les alertes ne sont pas configurées sur ce serveur */
  public_key: string | null
  devices: AlertDeviceDto[]
}

export interface AlertDeviceInput {
  endpoint: string
  p256dh: string
  auth: string
}
