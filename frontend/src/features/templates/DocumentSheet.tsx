import type { ReactNode, Ref } from 'react'
import type { ZoneDto } from '../../api/types/documentTemplates'
import { QrCode } from '../../components/QrCode'
import { MARK_COLUMNS } from '../../config/documentZones'
import { isPicture } from './zones'
import { FittedText } from './FittedText'
import { textStyle, zoneStyle, type Paper } from './sheetStyle'

interface DocumentSheetProps {
  paper: Paper
  /** Adresse de l'image du document, une fois téléchargée */
  background?: string | null
  onBackgroundLoad?: (image: HTMLImageElement) => void
  className?: string
  children: ReactNode
  ref?: Ref<HTMLDivElement>
}

/** Une face du document. Tout ce qu'elle contient se place en proportion de sa taille. */
export function DocumentSheet(props: DocumentSheetProps) {
  const { paper, background, onBackgroundLoad, className = '', children, ref } = props
  return (
    <div
      ref={ref}
      className={`relative w-full overflow-hidden bg-white [container-type:inline-size] ${className}`}
      style={{ aspectRatio: `${paper.width} / ${paper.height}` }}
    >
      {background && (
        <img
          src={background}
          alt=""
          draggable={false}
          onLoad={(event) => onBackgroundLoad?.(event.currentTarget)}
          className="pointer-events-none absolute inset-0 size-full select-none"
        />
      )}
      {children}
    </div>
  )
}

/** Ce qui est imprimé pour un élève. Une image absente laisse sa place vide. */
export interface SheetContent {
  texts: Partial<Record<ZoneDto['key'] | 'head_name', string>>
  images: Partial<Record<'photo' | 'logo' | 'signature' | 'stamp', string | null>>
  marks?: Record<string, string>[]
}

/** Zones remplies, comme sur le document imprimé. */
export function FilledZones({
  zones,
  paper,
  content,
}: {
  zones: ZoneDto[]
  paper: Paper
  content: SheetContent
}) {
  return (
    <>
      {zones.map(
        (zone, index) =>
          zone.cover && (
            <span
              key={`cover-${index}`}
              className="absolute"
              style={{ ...zoneStyle(zone, paper), backgroundColor: zone.cover }}
            />
          ),
      )}
      {zones.map((zone, index) => (
        <div key={index} className="absolute overflow-hidden" style={zoneStyle(zone, paper)}>
          <Filled zone={zone} paper={paper} content={content} />
        </div>
      ))}
    </>
  )
}

function Filled({ zone, paper, content }: { zone: ZoneDto; paper: Paper; content: SheetContent }) {
  const { texts, images } = content
  if (zone.key === 'marks') {
    return <MarksTable zone={zone} paper={paper} rows={content.marks ?? []} />
  }
  if (zone.key === 'qr_code') {
    return texts.qr_code ? <QrCode code={texts.qr_code} label="QR de l’élève" /> : null
  }
  if (isPicture(zone.key)) {
    const source = images[zone.key as 'photo' | 'logo']
    return source ? <img src={source} alt="" className="size-full object-contain" /> : null
  }
  if (zone.key === 'head_signature') {
    return (
      <div className="flex size-full flex-col">
        <div className="flex min-h-0 flex-1 mix-blend-multiply">
          {images.signature && (
            <img src={images.signature} alt="" className="h-full w-3/5 object-contain" />
          )}
          {images.stamp && (
            <img src={images.stamp} alt="" className="ml-auto h-full w-2/5 object-contain" />
          )}
        </div>
        <span style={textStyle(zone, paper)}>{texts.head_name}</span>
      </div>
    )
  }
  return (
    <span className="flex size-full items-center whitespace-nowrap" style={textStyle(zone, paper)}>
      <FittedText text={texts[zone.key]} />
    </span>
  )
}

export function MarksTable({
  zone,
  paper,
  rows,
}: {
  zone: ZoneDto
  paper: Paper
  rows: Record<string, string>[]
}) {
  const columns = zone.columns ?? []
  const lines = rows.length + (zone.header ? 1 : 0)
  const rowHeight = Math.min(zone.row_height ?? 7, zone.height / Math.max(lines, 1))
  const cell = zone.borders ? 'border border-[#a9b8cf]' : ''
  const titles = Object.fromEntries(MARK_COLUMNS.map((column) => [column.key, column.title]))
  return (
    <div className="flex h-full flex-col" style={textStyle(zone, paper)}>
      {(zone.header ? [titles, ...rows] : rows).map((row, index) => (
        <div key={index} className="flex" style={{ height: `${(rowHeight / zone.height) * 100}%` }}>
          {columns.map((column) => (
            <span
              key={column.key}
              className={`flex items-center overflow-hidden px-[0.5cqw] whitespace-nowrap ${cell} ${
                zone.header && index === 0 ? 'font-bold' : ''
              } ${CENTERED.has(column.key) ? 'justify-center' : ''}`}
              style={{ width: `${(column.width / zone.width) * 100}%` }}
            >
              {row[column.key]}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

const CENTERED = new Set(['value', 'coefficient', 'points', 'class_average'])
