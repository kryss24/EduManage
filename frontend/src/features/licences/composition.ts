import type { LicenceDto } from '../../api/types/licences'
import { moduleInfo, type ModuleKey } from '../../config/modules'

/** Ce que l'on glisse : un module, ou « Contient tout de la licence X ». */
export type LicenceItem = { module: ModuleKey } | { licence: string }

const byId = (licences: LicenceDto[], id: string) => licences.find((item) => item.id === id)

/** Licences reprises, directement ou par une autre. S'arrête même si les données bouclent. */
export function includedLicences(licence: LicenceDto, licences: LicenceDto[]): LicenceDto[] {
  const found = new Map<string, LicenceDto>()
  const visit = (current: LicenceDto) => {
    for (const id of current.includes) {
      const next = byId(licences, id)
      if (!next || next.id === licence.id || found.has(id)) continue
      found.set(id, next)
      visit(next)
    }
  }
  visit(licence)
  return [...found.values()]
}

/** Modules repris, avec la première licence qui les apporte. */
export function inheritedModules(licence: LicenceDto, licences: LicenceDto[]) {
  const inherited = new Map<ModuleKey, LicenceDto>()
  for (const source of includedLicences(licence, licences)) {
    for (const key of source.modules) if (!inherited.has(key)) inherited.set(key, source)
  }
  return inherited
}

export function allModules(licence: LicenceDto, licences: LicenceDto[]): Set<ModuleKey> {
  return new Set([...licence.modules, ...inheritedModules(licence, licences).keys()])
}

export const hasItem = (licence: LicenceDto, item: LicenceItem) =>
  'module' in item
    ? licence.modules.includes(item.module)
    : licence.includes.includes(item.licence)

export const itemLabel = (item: LicenceItem, licences: LicenceDto[]) =>
  'module' in item
    ? moduleInfo(item.module).label
    : `Contient tout de ${byId(licences, item.licence)?.name ?? '…'}`

/** Pourquoi ce dépôt est impossible ; `null` s'il est permis. */
export function refusal(
  target: LicenceDto,
  item: LicenceItem,
  licences: LicenceDto[],
): string | null {
  if (hasItem(target, item)) return 'Déjà dans cette licence'
  if ('module' in item) {
    const source = inheritedModules(target, licences).get(item.module)
    return source ? `Déjà repris de ${source.name}` : null
  }
  if (item.licence === target.id) return 'C’est cette licence'
  const source = byId(licences, item.licence)
  if (!source) return 'Licence introuvable'
  if (includedLicences(source, licences).some((included) => included.id === target.id)) {
    return `${source.name} contient déjà ${target.name}`
  }
  return includedLicences(target, licences).some((included) => included.id === source.id)
    ? 'Déjà reprise par une autre'
    : null
}

export function withItem(licence: LicenceDto, item: LicenceItem, present: boolean) {
  const toggle = <T,>(list: T[], value: T) =>
    present ? [...list, value] : list.filter((entry) => entry !== value)
  return 'module' in item
    ? { modules: toggle(licence.modules, item.module) }
    : { includes: toggle(licence.includes, item.licence) }
}
