import { getHumanErrorMessage } from '../api/errors'

export const MAX_EXCEL_FILE_BYTES = 5 * 1024 * 1024

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export interface ExcelColumnSpec {
  key: string
  label: string
  required?: boolean
  aliases?: string[]
  description: string
  example: string
  width?: number
}

export interface ExcelTemplateSpec {
  fileName: string
  sheetName: string
  columns: ExcelColumnSpec[]
  sampleRows: Array<Record<string, string>>
}

export interface SpreadsheetRow {
  rowNumber: number
  values: Record<string, string>
}

export interface ParsedSpreadsheetResult {
  fileName: string
  sheetName: string
  headers: string[]
  rows: SpreadsheetRow[]
  missingRequiredColumns: string[]
}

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

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim() || 'Données'
  return cleaned.slice(0, 31)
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

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function computeCrc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = (CRC32_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8)) >>> 0
  }
  return (crc ^ 0xffffffff) >>> 0
}

function createStoredZip(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder()
  const localChunks: Uint8Array[] = []
  const centralChunks: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name)
    const crc = computeCrc32(entry.data)
    const size = entry.data.length

    const localHeader = new Uint8Array(30 + nameBytes.length)
    const lv = new DataView(localHeader.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0x0800, true)
    lv.setUint16(8, 0, true)
    lv.setUint16(10, 0, true)
    lv.setUint16(12, 0, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, size, true)
    lv.setUint32(22, size, true)
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true)
    localHeader.set(nameBytes, 30)

    localChunks.push(localHeader, entry.data)

    const centralHeader = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(centralHeader.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, 0, true)
    cv.setUint16(14, 0, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, size, true)
    cv.setUint32(24, size, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint16(30, 0, true)
    cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true)
    cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, offset, true)
    centralHeader.set(nameBytes, 46)

    centralChunks.push(centralHeader)
    offset += localHeader.length + size
  }

  const centralSize = centralChunks.reduce((acc, c) => acc + c.length, 0)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true)
  ev.setUint16(6, 0, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)
  ev.setUint16(20, 0, true)

  const totalSize = offset + centralSize + eocd.length
  const out = new Uint8Array(totalSize)
  let cursor = 0
  for (const chunk of localChunks) {
    out.set(chunk, cursor)
    cursor += chunk.length
  }
  for (const chunk of centralChunks) {
    out.set(chunk, cursor)
    cursor += chunk.length
  }
  out.set(eocd, cursor)
  return out
}

function buildWorksheetXml(
  rows: string[][],
  widths: number[],
  boldFirstRow = true,
): string {
  const colsXml =
    widths.length > 0
      ? `<cols>${widths
          .map(
            (w, idx) =>
              `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`,
          )
          .join('')}</cols>`
      : ''

  const rowsXml = rows
    .map((cells, rowIdx) => {
      const rowNum = rowIdx + 1
      const styleAttr = boldFirstRow && rowIdx === 0 ? ' s="1"' : ''
      const cellsXml = cells
        .map((val, colIdx) => {
          const ref = `${columnIndexToLetter(colIdx)}${rowNum}`
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`
        })
        .join('')
      return `<row r="${rowNum}">${cellsXml}</row>`
    })
    .join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
</worksheet>`
}

export function buildXlsxBytes(template: ExcelTemplateSpec): Uint8Array {
  const encoder = new TextEncoder()
  const sheetName = sanitizeSheetName(template.sheetName)

  const dataHeaders = template.columns.map(
    (col) => `${col.label}${col.required ? ' *' : ''}`,
  )
  const dataRows: string[][] = [
    dataHeaders,
    ...template.sampleRows.map((sample) =>
      template.columns.map((col) => sample[col.key] ?? ''),
    ),
  ]
  const dataWidths = template.columns.map(
    (col) => col.width ?? Math.max(18, col.label.length + 6),
  )

  const instructionRows: string[][] = [
    ['Colonne', 'Clé technique', 'Obligatoire', 'Format et valeurs attendues', 'Exemple'],
    ...template.columns.map((col) => [
      col.label,
      col.key,
      col.required ? 'Oui' : 'Non',
      col.description,
      col.example,
    ]),
  ]

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/>
    <sheet name="Instructions" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="1"><fill><patternFill patternType="none"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`

  const sheet1Xml = buildWorksheetXml(dataRows, dataWidths)
  const sheet2Xml = buildWorksheetXml(instructionRows, [24, 20, 14, 48, 24])

  return createStoredZip([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheet1Xml) },
    { name: 'xl/worksheets/sheet2.xml', data: encoder.encode(sheet2Xml) },
  ])
}

export function buildXlsxBlob(template: ExcelTemplateSpec): Blob {
  const zipBytes = buildXlsxBytes(template)
  return new Blob([zipBytes.slice()], { type: XLSX_MIME })
}

export function downloadExcelTemplate(template: ExcelTemplateSpec): void {
  const blob = buildXlsxBlob(template)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = template.fileName
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

interface ZipEntryMeta {
  compression: number
  compressedSize: number
  localHeaderOffset: number
}

function readZipCentralDirectory(bytes: Uint8Array): Map<string, ZipEntryMeta> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder('utf-8')
  let eocdOffset = -1
  const minOffset = Math.max(0, bytes.length - 65557)
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Archive .xlsx invalide (répertoire central introuvable).')
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true)
  let cdOffset = view.getUint32(eocdOffset + 16, true)
  const entries = new Map<string, ZipEntryMeta>()

  for (let i = 0; i < totalEntries; i++) {
    if (cdOffset + 46 > bytes.length || view.getUint32(cdOffset, true) !== 0x02014b50) {
      throw new Error('Archive .xlsx corrompue.')
    }
    const compression = view.getUint16(cdOffset + 10, true)
    const compressedSize = view.getUint32(cdOffset + 20, true)
    const nameLen = view.getUint16(cdOffset + 28, true)
    const extraLen = view.getUint16(cdOffset + 30, true)
    const commentLen = view.getUint16(cdOffset + 32, true)
    const localHeaderOffset = view.getUint32(cdOffset + 42, true)
    const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen))

    entries.set(name.replace(/^\/+/, ''), {
      compression,
      compressedSize,
      localHeaderOffset,
    })
    cdOffset += 46 + nameLen + extraLen + commentLen
  }

  return entries
}

async function readZipEntryText(
  bytes: Uint8Array,
  entries: Map<string, ZipEntryMeta>,
  path: string,
): Promise<string | null> {
  const meta = entries.get(path.replace(/^\/+/, ''))
  if (!meta) return null

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(meta.localHeaderOffset, true) !== 0x04034b50) {
    throw new Error(`Entrée .xlsx corrompue : ${path}`)
  }
  const nameLen = view.getUint16(meta.localHeaderOffset + 26, true)
  const extraLen = view.getUint16(meta.localHeaderOffset + 28, true)
  const dataStart = meta.localHeaderOffset + 30 + nameLen + extraLen
  const payload = bytes.slice(dataStart, dataStart + meta.compressedSize)

  if (meta.compression === 0) {
    return new TextDecoder('utf-8').decode(payload)
  }
  if (meta.compression === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error(
        'Votre navigateur ne prend pas en charge la décompression .xlsx ; exportez en CSV UTF-8.',
      )
    }
    const stream = new Blob([payload])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'))
    return await new Response(stream).text()
  }

  throw new Error(`Méthode de compression ZIP non prise en charge (${meta.compression}).`)
}

function parseXml(xmlText: string): Document {
  return new DOMParser().parseFromString(xmlText, 'text/xml')
}

function extractSharedStrings(xmlText: string | null): string[] {
  if (!xmlText) return []
  const doc = parseXml(xmlText)
  const items = Array.from(doc.getElementsByTagName('si'))
  return items.map((si) => {
    const tNodes = Array.from(si.getElementsByTagName('t'))
    return tNodes.map((t) => t.textContent ?? '').join('')
  })
}

const BUILTIN_DATE_FMT_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47])

function isDateFormatCode(formatCode: string): boolean {
  const cleaned = formatCode.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').toLowerCase()
  return /[ydhms]/.test(cleaned) && !cleaned.includes('general')
}

function extractDateStyleIndices(stylesXml: string | null): Set<number> {
  const indices = new Set<number>()
  if (!stylesXml) return indices
  const doc = parseXml(stylesXml)
  const customDateFmtIds = new Set<number>()
  for (const fmt of Array.from(doc.getElementsByTagName('numFmt'))) {
    const id = Number(fmt.getAttribute('numFmtId'))
    const code = fmt.getAttribute('formatCode') ?? ''
    if (Number.isFinite(id) && isDateFormatCode(code)) {
      customDateFmtIds.add(id)
    }
  }
  const cellXfs = doc.getElementsByTagName('cellXfs')[0]
  if (!cellXfs) return indices
  const xfs = Array.from(cellXfs.getElementsByTagName('xf'))
  xfs.forEach((xf, idx) => {
    const numFmtId = Number(xf.getAttribute('numFmtId'))
    if (BUILTIN_DATE_FMT_IDS.has(numFmtId) || customDateFmtIds.has(numFmtId)) {
      indices.add(idx)
    }
  })
  return indices
}

function resolveFirstSheetMeta(
  workbookXml: string | null,
  relsXml: string | null,
): { sheetName: string; path: string } {
  let sheetName = 'Feuille 1'
  let targetRid: string | null = null

  if (workbookXml) {
    const wbDoc = parseXml(workbookXml)
    const firstSheet = wbDoc.getElementsByTagName('sheet')[0]
    if (firstSheet) {
      sheetName = firstSheet.getAttribute('name') || sheetName
      targetRid =
        firstSheet.getAttribute('r:id') ||
        firstSheet.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id',
        )
    }
  }

  if (relsXml && targetRid) {
    const relsDoc = parseXml(relsXml)
    for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
      if (rel.getAttribute('Id') === targetRid) {
        const target = (rel.getAttribute('Target') ?? '').replace(/^\/+/, '')
        const resolved = target.startsWith('xl/') ? target : `xl/${target}`
        return { sheetName, path: resolved }
      }
    }
  }

  return { sheetName, path: 'xl/worksheets/sheet1.xml' }
}

export async function parseXlsxBuffer(
  buffer: ArrayBuffer,
): Promise<{ sheetName: string; matrix: string[][] }> {
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Le fichier ne correspond pas à un classeur Excel (.xlsx) valide.')
  }

  const entries = readZipCentralDirectory(bytes)
  const workbookXml = await readZipEntryText(bytes, entries, 'xl/workbook.xml')
  const relsXml = await readZipEntryText(bytes, entries, 'xl/_rels/workbook.xml.rels')
  const { sheetName, path } = resolveFirstSheetMeta(workbookXml, relsXml)

  const sheetXml =
    (await readZipEntryText(bytes, entries, path)) ??
    (await readZipEntryText(bytes, entries, 'xl/worksheets/sheet1.xml'))
  if (!sheetXml) {
    throw new Error('Aucune feuille de calcul détectée dans le fichier Excel.')
  }

  const sharedStrings = extractSharedStrings(
    await readZipEntryText(bytes, entries, 'xl/sharedStrings.xml'),
  )
  const dateStyleIndices = extractDateStyleIndices(
    await readZipEntryText(bytes, entries, 'xl/styles.xml'),
  )

  const sheetDoc = parseXml(sheetXml)
  const rowElements = Array.from(sheetDoc.getElementsByTagName('row'))
  const matrix: string[][] = []

  for (const rowEl of rowElements) {
    const cells = Array.from(rowEl.getElementsByTagName('c'))
    const rowValues: string[] = []
    let fallbackCol = 0

    for (const cell of cells) {
      const ref = cell.getAttribute('r')
      const colIdx = ref ? letterToColumnIndex(ref) : fallbackCol
      fallbackCol = colIdx + 1

      const type = cell.getAttribute('t') ?? ''
      const styleIdxAttr = cell.getAttribute('s')
      const styleIdx = styleIdxAttr !== null ? Number(styleIdxAttr) : -1
      const vNode = cell.getElementsByTagName('v')[0]
      const rawValue = vNode?.textContent ?? ''

      let text = ''
      if (type === 's') {
        const idx = Number(rawValue)
        text = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : ''
      } else if (type === 'inlineStr') {
        const isNode = cell.getElementsByTagName('is')[0]
        if (isNode) {
          text = Array.from(isNode.getElementsByTagName('t'))
            .map((t) => t.textContent ?? '')
            .join('')
        }
      } else if (type === 'b') {
        text = rawValue === '1' ? 'true' : 'false'
      } else if (type === 'str' || type === 'e') {
        text = rawValue
      } else if (rawValue !== '') {
        const numeric = Number(rawValue)
        if (
          Number.isFinite(numeric) &&
          dateStyleIndices.has(styleIdx) &&
          numeric > 0
        ) {
          text = excelSerialToIsoDate(numeric)
        } else {
          text = rawValue
        }
      }

      while (rowValues.length <= colIdx) {
        rowValues.push('')
      }
      rowValues[colIdx] = text.trim()
    }

    if (rowValues.some((val) => val !== '')) {
      matrix.push(rowValues)
    }
  }

  return { sheetName, matrix }
}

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
  return key ? mapping[key] ?? null : null
}

export interface ParsedImportRow<TPayload> {
  rowNumber: number
  summary: string
  payload?: TPayload
  error?: string
}

export interface ImportRowOutcome {
  rowNumber: number
  summary: string
  status: 'created' | 'error'
  message?: string
}

export interface ValidImportRow<TPayload> {
  rowNumber: number
  summary: string
  payload: TPayload
}

export async function runBatchImport<TPayload>(
  rows: ValidImportRow<TPayload>[],
  createFn: (payload: TPayload) => Promise<unknown>,
): Promise<ImportRowOutcome[]> {
  const outcomes: ImportRowOutcome[] = []
  for (const row of rows) {
    try {
      await createFn(row.payload)
      outcomes.push({
        rowNumber: row.rowNumber,
        summary: row.summary,
        status: 'created',
      })
    } catch (err) {
      outcomes.push({
        rowNumber: row.rowNumber,
        summary: row.summary,
        status: 'error',
        message: getHumanErrorMessage(err),
      })
    }
  }
  return outcomes
}
