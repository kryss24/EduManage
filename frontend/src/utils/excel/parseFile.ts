import { normalizeHeaderKey } from './cells'
import { parseXlsxBuffer } from './parseXlsx'
import type { ExcelColumnSpec, ParsedSpreadsheetResult, SpreadsheetRow } from './types'

export const MAX_EXCEL_FILE_BYTES = 5 * 1024 * 1024

export function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const firstLine = clean.split(/\r?\n/)[0] ?? ''
  const semicolonCount = (firstLine.match(/;/g) ?? []).length
  const commaCount = (firstLine.match(/,/g) ?? []).length
  const delimiter = semicolonCount > commaCount ? ';' : ','

  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    const next = clean[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        currentField += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim())
      currentField = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') {
        i++
      }
      currentRow.push(currentField.trim())
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow)
      }
      currentRow = []
      currentField = ''
    } else {
      currentField += ch
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim())
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow)
    }
  }

  return rows
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return await file.arrayBuffer()
  }
  return await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result)
      } else {
        reject(new Error('Lecture binaire du fichier impossible.'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Lecture du fichier impossible.'))
    reader.readAsArrayBuffer(file)
  })
}

export async function parseSpreadsheetFile(
  file: File,
  columns: ExcelColumnSpec[],
): Promise<ParsedSpreadsheetResult> {
  if (file.size === 0) {
    throw new Error('Le fichier sélectionné est vide.')
  }
  if (file.size > MAX_EXCEL_FILE_BYTES) {
    throw new Error('Le fichier dépasse la taille maximale autorisée de 5 Mo.')
  }

  const lowerName = file.name.toLowerCase()
  const buffer = await readFileAsArrayBuffer(file)
  const head = new Uint8Array(buffer.slice(0, 8))

  // Détection fichier binaire Excel 97-2003 (.xls, OLE2)
  if (
    head.length >= 4 &&
    head[0] === 0xd0 &&
    head[1] === 0xcf &&
    head[2] === 0x11 &&
    head[3] === 0xe0
  ) {
    throw new Error(
      'Le format .xls (Excel 97-2003) n’est pas pris en charge : enregistrez le fichier au format .xlsx ou .csv.',
    )
  }

  let sheetName = 'CSV'
  let matrix: string[][]

  if (lowerName.endsWith('.xlsx')) {
    const parsed = await parseXlsxBuffer(buffer)
    sheetName = parsed.sheetName
    matrix = parsed.matrix
  } else if (lowerName.endsWith('.csv')) {
    const text = new TextDecoder('utf-8').decode(buffer)
    matrix = parseCsvText(text)
  } else if (lowerName.endsWith('.xls')) {
    throw new Error(
      'Le format .xls (Excel 97-2003) n’est pas pris en charge : enregistrez le fichier au format .xlsx ou .csv.',
    )
  } else {
    throw new Error('Format non pris en charge. Utilisez un fichier Excel (.xlsx) ou .csv.')
  }

  if (matrix.length < 2) {
    throw new Error(
      'Le fichier ne contient aucune ligne de données exploitable sous la ligne d’en-têtes.',
    )
  }

  const headers = matrix[0] ?? []
  const colKeyByIndex = new Map<number, string>()
  const matchedKeys = new Set<string>()

  headers.forEach((rawHeader, idx) => {
    const norm = normalizeHeaderKey(rawHeader)
    if (!norm) return
    const matched = columns.find((col) => {
      if (normalizeHeaderKey(col.key) === norm) return true
      if (normalizeHeaderKey(col.label) === norm) return true
      return (col.aliases ?? []).some((alias) => normalizeHeaderKey(alias) === norm)
    })
    if (matched) {
      colKeyByIndex.set(idx, matched.key)
      matchedKeys.add(matched.key)
    } else {
      colKeyByIndex.set(idx, norm)
    }
  })

  const missingRequiredColumns = columns
    .filter((col) => col.required && !matchedKeys.has(col.key))
    .map((col) => col.label)

  const rows: SpreadsheetRow[] = []
  for (let i = 1; i < matrix.length; i++) {
    const rawCells = matrix[i] ?? []
    const values: Record<string, string> = {}
    let hasValue = false
    headers.forEach((_, colIdx) => {
      const key = colKeyByIndex.get(colIdx)
      if (!key) return
      const cellVal = (rawCells[colIdx] ?? '').trim()
      if (cellVal !== '') hasValue = true
      values[key] = cellVal
    })
    if (hasValue) {
      rows.push({ rowNumber: i + 1, values })
    }
  }

  if (rows.length === 0) {
    throw new Error('Aucune ligne de données non vide trouvée dans le fichier.')
  }

  return {
    fileName: file.name,
    sheetName,
    headers,
    rows,
    missingRequiredColumns,
  }
}
