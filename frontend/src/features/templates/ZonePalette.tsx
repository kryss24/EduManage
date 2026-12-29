import type { DocumentKind, ZoneDto, ZoneKey } from '../../api/types/documentTemplates'
import { MASK, zoneGroupsOf, type ZoneInfo } from '../../config/documentZones'

interface ZonePaletteProps {
  kind: DocumentKind
  zones: ZoneDto[]
  onDrag: (key: ZoneKey | null) => void
  /** Pose la zone, ou montre celle qui est déjà posée. */
  onPick: (key: ZoneKey) => void
}

/** À gauche : tout ce qui peut être imprimé sur le document. */
export function ZonePalette({ kind, zones, onDrag, onPick }: ZonePaletteProps) {
  const groups = zoneGroupsOf(kind)
  const placed = new Set(zones.map((zone) => zone.key))
  const available = groups.flatMap((group) => group.zones)
  const count = available.filter((zone) => placed.has(zone.key)).length
  const masks = zones.filter((zone) => zone.key === 'mask').length

  return (
    <section aria-labelledby="palette-title" className="space-y-4">
      <div>
        <h2 id="palette-title" className="text-lg font-semibold">
          Informations à placer
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          {count} {count > 1 ? 'zones placées' : 'zone placée'} sur {available.length}
        </p>
      </div>
      {groups.map((group) => (
        <Group key={group.label} label={group.label}>
          {group.zones.map((zone) => (
            <Item
              key={zone.key}
              zone={zone}
              isPlaced={placed.has(zone.key)}
              onDrag={onDrag}
              onPick={onPick}
            />
          ))}
        </Group>
      ))}
      <Group label="Document déjà rempli">
        <Item zone={MASK} isPlaced={false} onDrag={onDrag} onPick={onPick} />
        <li className="col-span-full text-xs text-[var(--color-text-muted)]">
          Posez un cache sur chaque texte à effacer.{masks > 0 && ` ${masks} en place.`}
        </li>
      </Group>
    </section>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-[var(--color-text-muted)]">{label}</h3>
      <ul className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">{children}</ul>
    </div>
  )
}

interface ItemProps {
  zone: ZoneInfo
  isPlaced: boolean
  onDrag: (key: ZoneKey | null) => void
  onPick: (key: ZoneKey) => void
}

function Item({ zone, isPlaced, onDrag, onPick }: ItemProps) {
  return (
    <li>
      <button
        type="button"
        draggable={!isPlaced}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData('text/plain', '')
          onDrag(zone.key)
        }}
        onDragEnd={() => onDrag(null)}
        onClick={() => onPick(zone.key)}
        className={`flex min-h-10 w-full items-center gap-2 rounded-lg border px-2.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
          isPlaced
            ? 'cursor-pointer border-[var(--color-ruling)] bg-[var(--color-bg)] text-[var(--color-text-muted)]'
            : 'cursor-grab border-[var(--color-border)] bg-white font-medium hover:border-[var(--color-primary)]'
        }`}
      >
        <span aria-hidden="true" className="text-xs tracking-tighter text-[#8296b3]">
          ⋮⋮
        </span>
        <span className="flex-1">{zone.label}</span>
        {isPlaced && (
          <>
            <span className="sr-only">, déjà placé</span>
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
              <circle cx="8" cy="8" r="7" fill="var(--color-primary)" />
              <path d="M4.8 8.2l2.2 2.2 4.2-4.6" fill="none" stroke="#fff" strokeWidth="1.6" />
            </svg>
          </>
        )}
      </button>
    </li>
  )
}
