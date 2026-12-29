import { useRef, useState, type DragEvent } from 'react'
import type {
  DocumentTemplateDto,
  TemplateSide,
  ZoneKey,
} from '../../api/types/documentTemplates'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { SIDE_LABELS } from '../../config/documentZones'
import { createCoverSampler, type CoverSampler } from './coverColor'
import { DocumentSheet } from './DocumentSheet'
import { ZoneBox } from './ZoneBox'
import { ZonePalette } from './ZonePalette'
import { createZone, type DraftZone } from './zones'
import { ZoneSettings } from './ZoneSettings'

interface EditorBoardProps {
  template: DocumentTemplateDto
  zones: DraftZone[]
  onChange: (update: (current: DraftZone[]) => DraftZone[]) => void
}

const ZOOMS = [50, 75, 100, 125, 150, 200]
const BOX_KEYS = ['x', 'y', 'width', 'height', 'cover'] as const

/** Liste des informations, document, réglages de la zone choisie. */
export function EditorBoard({ template, zones, onChange }: EditorBoardProps) {
  const [side, setSide] = useState<TemplateSide>('front')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(100)
  const dragged = useRef<ZoneKey | null>(null)
  const sampler = useRef<CoverSampler | null>(null)
  const background = useProtectedImage(template.pages.find((page) => page.side === side)?.url)
  const selected = zones.find((zone) => zone.id === selectedId)

  /** Un cache prend la couleur du papier à l'endroit où il se trouve. */
  const withCover = (zone: DraftZone): DraftZone =>
    zone.cover && sampler.current ? { ...zone, cover: sampler.current(zone) } : zone

  const replace = (next: DraftZone) =>
    onChange((current) =>
      current.map((zone) => {
        if (zone.id !== next.id) return zone
        return BOX_KEYS.some((key) => zone[key] !== next[key]) ? withCover(next) : next
      }),
    )
  const remove = (id: string) => {
    onChange((current) => current.filter((zone) => zone.id !== id))
    setSelectedId(null)
  }
  const add = (key: ZoneKey, center?: { x: number; y: number }) => {
    const zone = withCover(createZone(template, key, side, center))
    onChange((current) => [...current, zone])
    setSelectedId(zone.id)
  }
  const pick = (key: ZoneKey) => {
    const placed = key !== 'mask' && zones.find((zone) => zone.key === key)
    if (!placed) return add(key)
    setSide(placed.side)
    setSelectedId(placed.id)
  }
  const drop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    const key = dragged.current
    if (!key) return
    const sheet = event.currentTarget.querySelector('[data-sheet]')!.getBoundingClientRect()
    add(key, {
      x: ((event.clientX - sheet.left) / sheet.width) * template.width,
      y: ((event.clientY - sheet.top) / sheet.height) * template.height,
    })
  }

  return (
    <div className="grid gap-6 rounded-xl border border-[var(--color-border)] bg-white p-3 sm:p-5 lg:grid-cols-[13.5rem_minmax(0,1fr)] xl:grid-cols-[13.5rem_minmax(0,1fr)_15.5rem]">
      <div className="max-lg:order-last lg:row-span-2 xl:row-span-1">
        <ZonePalette
          kind={template.kind}
          zones={zones}
          onDrag={(key) => {
            dragged.current = key
          }}
          onPick={pick}
        />
      </div>
      <div className="min-w-0 self-start lg:sticky lg:top-0">
        <SheetToolbar
          sides={template.pages.map((page) => page.side)}
          side={side}
          onSide={(next) => {
            sampler.current = null
            setSide(next)
            setSelectedId(null)
          }}
          zoom={zoom}
          onZoom={setZoom}
        />
        <div
          role="group"
          aria-label="Document"
          onDragOver={(event) => dragged.current && event.preventDefault()}
          onDrop={drop}
          className="overflow-auto rounded-lg bg-[var(--color-bg)] p-3 sm:p-4"
        >
          <div data-sheet style={{ width: `${zoom}%` }} className="mx-auto">
            <DocumentSheet
              paper={template}
              background={background}
              onBackgroundLoad={(image) => {
                sampler.current = createCoverSampler(image, template.width)
              }}
              className="shadow-sm ring-1 ring-[var(--color-border)]"
            >
              {zones
                .filter((zone) => zone.side === side)
                // Les caches dessous : ils n'effacent jamais une information
                .sort((a, b) => Number(b.key === 'mask') - Number(a.key === 'mask'))
                .map((zone) => (
                  <ZoneBox
                    key={zone.id}
                    zone={zone}
                    paper={template}
                    isSelected={zone.id === selectedId}
                    onSelect={() => setSelectedId(zone.id)}
                    onChange={replace}
                    onRemove={() => remove(zone.id)}
                  />
                ))}
            </DocumentSheet>
          </div>
        </div>
        <p className="mt-2 text-xs text-[var(--color-text-muted)]">
          Glissez une information sur le document, ou cliquez dessus. Au clavier : flèches pour
          déplacer, Maj et flèches pour agrandir, Suppr pour retirer.
        </p>
      </div>
      <div className="min-w-0 lg:col-start-2 xl:col-start-3">
        {selected ? (
          <ZoneSettings
            key={selected.id}
            zone={selected}
            paper={template}
            onChange={replace}
            onRemove={() => remove(selected.id)}
          />
        ) : (
          <p className="text-sm text-[var(--color-text-muted)]">
            Choisissez une zone sur le document pour la régler.
          </p>
        )}
      </div>
    </div>
  )
}

const STEP =
  'size-9 cursor-pointer rounded-lg text-lg font-medium hover:bg-[var(--color-surface-muted)] disabled:cursor-default disabled:opacity-40'

function SheetToolbar({
  sides,
  side,
  onSide,
  zoom,
  onZoom,
}: {
  sides: TemplateSide[]
  side: TemplateSide
  onSide: (side: TemplateSide) => void
  zoom: number
  onZoom: (zoom: number) => void
}) {
  const position = ZOOMS.indexOf(zoom)
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
      {sides.length > 1 ? (
        <div role="group" aria-label="Face" className="flex gap-1">
          {sides.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === side}
              onClick={() => onSide(item)}
              className={`min-h-9 cursor-pointer rounded-lg px-3 ${
                item === side
                  ? 'bg-[var(--color-primary-light)] font-semibold text-[var(--color-primary)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
              }`}
            >
              {SIDE_LABELS[item]}
            </button>
          ))}
        </div>
      ) : (
        <span className="text-[var(--color-text-muted)]">Page 1 / 1</span>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Réduire"
          disabled={position === 0}
          onClick={() => onZoom(ZOOMS[position - 1]!)}
          className={STEP}
        >
          −
        </button>
        <span className="w-12 text-center tabular-nums">{zoom} %</span>
        <button
          type="button"
          aria-label="Agrandir"
          disabled={position === ZOOMS.length - 1}
          onClick={() => onZoom(ZOOMS[position + 1]!)}
          className={STEP}
        >
          +
        </button>
      </div>
    </div>
  )
}
