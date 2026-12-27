import type { ModuleKey } from '../../config/modules'

export interface LicenceDto {
  id: string
  name: string
  /** Modules posés dans cette licence, sans ceux qu'elle reprend. */
  modules: ModuleKey[]
  /** « Contient tout de la licence X » : identifiants des licences reprises. */
  includes: string[]
  updated_at: string
}

export type LicenceInput = Partial<Pick<LicenceDto, 'name' | 'modules' | 'includes'>>
