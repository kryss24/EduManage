/**
 * Génère un document PDF minimaliste valide (%PDF-1.4) en mémoire pour les mocks MSW.
 */
export function buildMinimalPdfBytes(lines: ReadonlyArray<string>): Uint8Array {
  const escaped = lines
    .map((line, index) => {
      const safe = line.replace(/[()\\]/g, '')
      return `${index === 0 ? '' : '0 -18 Td '}(${safe}) Tj`
    })
    .join('\n')

  const streamContent = `BT\n/F1 12 Tf\n50 750 Td\n${escaped}\nET`
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${streamContent.length} >> stream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj
  }
  const xrefStart = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`

  return new TextEncoder().encode(pdf)
}

export function buildMinimalBatchExportBytes(classroomName: string, sequenceNumber: number): Uint8Array {
  return buildMinimalPdfBytes([
    `EduManage - Bulletins groupés ${classroomName}`,
    `Séquence ${sequenceNumber} (Archive mock)`,
  ])
}
