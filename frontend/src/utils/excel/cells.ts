export function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/\*/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function normalizeIsoDateInput(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed)
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const month = Number(isoMatch[2])
    const day = Number(isoMatch[3])
    return formatValidatedIsoDate(year, month, day)
  }

  const frMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed)
  if (frMatch) {
    const day = Number(frMatch[1])
    const month = Number(frMatch[2])
    const year = Number(frMatch[3])
    return formatValidatedIsoDate(year, month, day)
  }

  return null
}

function formatValidatedIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null
  }
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function parseBooleanCell(raw: string, defaultValue = true): boolean {
  const normalized = normalizeHeaderKey(raw)
  if (!normalized) return defaultValue
  if (['oui', 'o', 'yes', 'y', 'true', '1', 'actif', 'active'].includes(normalized)) {
    return true
  }
  if (['non', 'n', 'no', 'false', '0', 'inactif', 'inactive'].includes(normalized)) {
    return false
  }
  return defaultValue
}

export function columnIndexToLetter(index: number): string {
  let num = index + 1
  let result = ''
  while (num > 0) {
    const rem = (num - 1) % 26
    result = String.fromCharCode(65 + rem) + result
    num = Math.floor((num - 1) / 26)
  }
  return result
}

export function letterToColumnIndex(colRef: string): number {
  const letters = colRef.replace(/[^A-Za-z]/g, '').toUpperCase()
  let index = 0
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64)
  }
  return Math.max(0, index - 1)
}

export function excelSerialToIsoDate(serial: number): string {
  const adjusted = serial > 59 ? serial - 1 : serial
  const utcMs = Date.UTC(1899, 11, 31) + Math.round(adjusted) * 86400 * 1000
  const d = new Date(utcMs)
  const year = d.getUTCFullYear()
  const month = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function findOptionByNameOrId<T extends { id: string }>(
  items: T[],
  query: string,
  getLabel: (item: T) => string,
): T | undefined {
  const trimmed = query.trim()
  if (!trimmed) return undefined
  const lower = trimmed.toLowerCase()
  const normalizedQuery = normalizeHeaderKey(trimmed)
  return items.find(
    (item) =>
      item.id.toLowerCase() === lower ||
      getLabel(item).trim().toLowerCase() === lower ||
      normalizeHeaderKey(getLabel(item)) === normalizedQuery,
  )
}

export function normalizeChoiceCell<T extends string>(
  raw: string,
  mapping: Record<string, T>,
): T | null {
  const key = normalizeHeaderKey(raw)
  return key ? (mapping[key] ?? null) : null
}
