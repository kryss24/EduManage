export const MAX_STUDENT_PHOTO_BYTES = 2 * 1024 * 1024

export async function validateStudentImageFile(
  file: File,
  subject = 'La photo',
): Promise<{ valid: true } | { valid: false; message: string }> {
  if (file.size === 0) {
    return { valid: false, message: 'Le fichier sélectionné est vide.' }
  }
  if (file.size > MAX_STUDENT_PHOTO_BYTES) {
    return {
      valid: false,
      message: `${subject} dépasse la taille maximale autorisée de 2 Mo.`,
    }
  }
  if (file.type && file.type !== 'image/png' && file.type !== 'image/jpeg') {
    return {
      valid: false,
      message: 'Format non supporté. Sélectionnez une image PNG ou JPG.',
    }
  }

  const buffer = await file.slice(0, 8).arrayBuffer()
  const bytes = new Uint8Array(buffer)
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

  if (!isPng && !isJpeg) {
    return {
      valid: false,
      message: 'Le contenu du fichier ne correspond pas à une image PNG ou JPG valide.',
    }
  }
  return { valid: true }
}
