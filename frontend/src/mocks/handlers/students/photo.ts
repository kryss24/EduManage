import type { MockStudentRecord } from '../../seed'

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024

export function hasValidImageMagicBytes(bytes: Uint8Array): boolean {
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  return isPng || isJpeg
}

export function extractMultipartFileBytes(raw: Uint8Array): Uint8Array | null {
  // Recherche la séquence \r\n\r\n marquant la fin des en-têtes multipart de la première partie
  let headerEnd = -1
  for (let i = 0; i < raw.length - 3; i += 1) {
    if (raw[i] === 13 && raw[i + 1] === 10 && raw[i + 2] === 13 && raw[i + 3] === 10) {
      headerEnd = i + 4
      break
    }
  }
  if (headerEnd === -1) return null

  // Retire le délimiteur de fin (\r\n--boundary--) s'il est présent
  let bodyEnd = raw.length
  for (let i = raw.length - 4; i >= headerEnd; i -= 1) {
    if (raw[i] === 13 && raw[i + 1] === 10 && raw[i + 2] === 45 && raw[i + 3] === 45) {
      bodyEnd = i
      break
    }
  }
  return raw.slice(headerEnd, bodyEnd)
}

export function buildReencodedAvatarSvg(student: MockStudentRecord): string {
  const initials =
    `${student.first_name[0] ?? ''}${student.last_name[0] ?? ''}`.toUpperCase() || 'EL'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#15803d"/><text x="48" y="55" font-family="sans-serif" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">${initials}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

/** Garde l'image envoyée, sous la forme d'une adresse `data:`. */
export function toDataUrl(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `data:image/${bytes[0] === 0x89 ? 'png' : 'jpeg'};base64,${btoa(binary)}`
}
