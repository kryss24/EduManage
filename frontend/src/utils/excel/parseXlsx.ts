import { letterToColumnIndex, excelSerialToIsoDate } from './cells'
import { readZipCentralDirectory, readZipEntryText } from './zip'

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
  const cleaned = formatCode
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .toLowerCase()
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
        if (Number.isFinite(numeric) && dateStyleIndices.has(styleIdx) && numeric > 0) {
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
