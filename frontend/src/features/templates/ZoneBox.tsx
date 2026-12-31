import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { QrCode } from '../../components/QrCode'
import { zoneInfo } from '../../config/documentZones'
import { MarksTable } from './DocumentSheet'
import { SAMPLE_CODE } from './example'
import { textStyle, zoneStyle, type Paper } from './sheetStyle'
import { moveTo, resizeTo, type DraftZone } from './zones'

interface ZoneBoxProps {
  zone: DraftZone
  paper: Paper
  isSelected: boolean
  onSelect: () => void
  onChange: (zone: DraftZone) => void
  onRemove: () => void
}

type Corner = 'tl' | 'tr' | 'bl' | 'br'
interface Grab {
  zone: DraftZone
  corner: Corner | null
  x: number
  y: number
  /** Millimètres par pixel */
  scale: number
}

const CORNERS: Record<Corner, string> = {
  tl: '-top-1.5 -left-1.5 cursor-nwse-resize',
  tr: '-top-1.5 -right-1.5 cursor-nesw-resize',
  bl: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
  br: '-right-1.5 -bottom-1.5 cursor-nwse-resize',
}
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

function stretch({ zone, corner }: Grab, dx: number, dy: number, paper: Paper): DraftZone {
  const fromLeft = corner === 'tl' || corner === 'bl'
  const fromTop = corner === 'tl' || corner === 'tr'
  // Un coin ne dépasse ni le bord de la page, ni le coin opposé
  const left = fromLeft ? Math.max(-zone.x, Math.min(dx, zone.width - 2)) : 0
  const top = fromTop ? Math.max(-zone.y, Math.min(dy, zone.height - 2)) : 0
  const box = {
    x: zone.x + left,
    y: zone.y + top,
    width: fromLeft ? zone.width - left : zone.width + dx,
    height: fromTop ? zone.height - top : zone.height + dy,
  }
  return resizeTo(zone, box, paper)
}

/** Une zone sur le document : elle se glisse, s'étire, et se règle au clavier. */
export function ZoneBox({ zone, paper, isSelected, onSelect, onChange, onRemove }: ZoneBoxProps) {
  const grab = useRef<Grab | null>(null)
  const { label } = zoneInfo(zone.key)

  const start = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const sheet = event.currentTarget.closest('[data-sheet]')!.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    const scale = paper.width / (sheet.width || 1)
    const corner = (event.currentTarget.dataset.corner as Corner | undefined) ?? null
    grab.current = { zone, corner, x: event.clientX, y: event.clientY, scale }
    onSelect()
  }
  const move = (event: PointerEvent) => {
    const from = grab.current
    if (!from) return
    event.stopPropagation()
    const dx = (event.clientX - from.x) * from.scale
    const dy = (event.clientY - from.y) * from.scale
    onChange(
      from.corner
        ? stretch(from, dx, dy, paper)
        : moveTo(from.zone, from.zone.x + dx, from.zone.y + dy, paper),
    )
  }
  const stop = () => {
    grab.current = null
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key]
    if (arrow) {
      event.preventDefault()
      const [dx, dy] = arrow
      onChange(
        event.shiftKey
          ? resizeTo(zone, { ...zone, width: zone.width + dx, height: zone.height + dy }, paper)
          : moveTo(zone, zone.x + dx, zone.y + dy, paper),
      )
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onRemove()
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect()
    }
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={`${label}, à ${zone.x} mm de la gauche et ${zone.y} mm du haut`}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onFocus={onSelect}
      onKeyDown={handleKeyDown}
      className={`absolute cursor-move touch-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] ${
        isSelected ? 'z-10 ring-2 ring-[var(--color-primary)]' : 'ring-1 ring-[var(--color-primary)]/50'
      }`}
      style={zoneStyle(zone, paper)}
    >
      {zone.cover && (
        <span className="absolute inset-0" style={{ backgroundColor: zone.cover }} />
      )}
      <span
        className={`absolute inset-0 overflow-hidden ${
          zone.key === 'mask'
            ? 'bg-[repeating-linear-gradient(135deg,transparent_0_5px,rgb(11_74_154/0.12)_5px_6px)]'
            : isSelected
              ? 'bg-[#cfe0f7]/70'
              : 'bg-[var(--color-primary-light)]/60'
        }`}
      >
        <ZoneLabel zone={zone} paper={paper} label={label} />
      </span>
      {isSelected &&
        (Object.keys(CORNERS) as Corner[]).map((corner) => (
          <span
            key={corner}
            aria-hidden="true"
            data-corner={corner}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={stop}
            onPointerCancel={stop}
            className={`absolute size-3 touch-none rounded-full border-2 border-[var(--color-primary)] bg-white after:absolute after:-inset-2 ${CORNERS[corner]}`}
          />
        ))}
    </div>
  )
}

function ZoneLabel({ zone, paper, label }: { zone: DraftZone; paper: Paper; label: string }) {
  if (zone.key === 'marks') {
    const empty = Array.from({ length: Math.floor(zone.height / (zone.row_height ?? 7)) - 1 })
    return <MarksTable zone={zone} paper={paper} rows={empty.map(() => ({}))} />
  }
  if (zone.key === 'qr_code') return <QrCode code={SAMPLE_CODE} label={label} />
  const isBig = zone.key === 'photo' || zone.key === 'logo' || zone.key === 'head_signature'
  return (
    <span
      className={`flex size-full items-center whitespace-nowrap ${isBig || zone.key === 'mask' ? 'justify-center' : ''}`}
      style={textStyle(zone, paper)}
    >
      <span className={isBig || zone.key === 'mask' ? '' : 'w-full'}>{label}</span>
    </span>
  )
}
