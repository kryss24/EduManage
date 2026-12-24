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
