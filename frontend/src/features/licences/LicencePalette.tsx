import { useState, type ReactNode } from 'react'
import type { LicenceDto } from '../../api/types/licences'
import { ActionIcon, Button } from '../../components/ui'
import { MODULE_GROUPS, MODULES } from '../../config/modules'
import { allModules, itemLabel, type LicenceItem } from './composition'
import { dragProps, type Dragged, type OnDrag } from './dragging'
import { Grip, SoonTag } from './ItemChip'

interface PaletteProps {
  licences: LicenceDto[]
  dragged: Dragged | null
  onDrag: OnDrag
  onPick: (item: LicenceItem) => void
  onRemove: (dragged: Dragged) => void
  onCreate: () => void
  onShow: (id: string) => void
}

/** À gauche : les licences, puis tout ce qui se glisse dedans. */
export function LicencePalette({
  licences,
  dragged,
  onDrag,
  onPick,
  onRemove,
  onCreate,
  onShow,
}: PaletteProps) {
  const used = new Set(licences.flatMap((licence) => [...allModules(licence, licences)]))
  const unused = MODULES.filter((item) => !used.has(item.key)).length
  const canRemove = Boolean(dragged?.from)

  return (
    <div
      onDragOver={(event) => canRemove && event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        if (dragged?.from) onRemove(dragged)
      }}
      className="relative space-y-6"
    >
      <section aria-labelledby="licence-list">
        <h3 id="licence-list" className="mb-2 text-sm font-semibold">
          Mes licences
        </h3>
        <ul className="mb-3 divide-y divide-[var(--color-ruling)]">
          {licences.map((licence) => (
            <li key={licence.id}>
              <button
                type="button"
                onClick={() => onShow(licence.id)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded px-1 text-left text-sm hover:bg-[var(--color-primary-light)]"
              >
                <span className="min-w-0 font-medium break-words">{licence.name}</span>
                <span className="shrink-0 text-[var(--color-text-muted)]">
                  {allModules(licence, licences).size} modules
                </span>
              </button>
            </li>
          ))}
        </ul>
        <Button className="w-full" onClick={onCreate}>
          <ActionIcon name="add" />
          Créer une licence
        </Button>
      </section>

      <section aria-labelledby="module-list">
        <h3 id="module-list" className="text-sm font-semibold">
          Modules à glisser
        </h3>
        <p className="mb-3 text-sm text-[var(--color-text-muted)]">
          Ou cliquez dessus pour choisir les licences.
        </p>
        {unused > 0 && (
          <p className="mb-3 text-sm font-medium text-[#8a3500]">
            {unused > 1
              ? `${unused} modules ne sont dans aucune licence.`
              : '1 module n’est dans aucune licence.'}
          </p>
        )}
        <div className="space-y-4">
          {licences.length > 0 && (
            <PaletteGroup label="Licences entières">
              {licences.map(({ id }) => (
                <PaletteItem
                  key={id}
                  item={{ licence: id }}
                  label={itemLabel({ licence: id }, licences)}
                  onDrag={onDrag}
                  onPick={onPick}
                />
              ))}
            </PaletteGroup>
          )}
          {MODULE_GROUPS.map((group) => (
            <PaletteGroup key={group.label} label={group.label}>
              {group.modules.map((module) => (
                <PaletteItem
                  key={module.key}
                  item={{ module: module.key }}
                  label={module.label}
                  isSoon={'soon' in module}
                  isUnused={!used.has(module.key)}
                  onDrag={onDrag}
                  onPick={onPick}
                />
              ))}
            </PaletteGroup>
          ))}
        </div>
      </section>

      {canRemove && (
        <p className="absolute -inset-2 z-10 rounded-lg border-2 border-dashed border-[var(--color-danger)] bg-white/90 text-center text-sm font-semibold text-[var(--color-red-ink)]">
          <span className="sticky top-24 block p-6">Déposer ici pour retirer</span>
        </p>
      )}
    </div>
  )
}

function PaletteGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-1.5 text-sm text-[var(--color-text-muted)]">{label}</h4>
      <ul className="space-y-1.5">{children}</ul>
    </div>
  )
}

function PaletteItem({
  item,
  label,
  isSoon,
  isUnused,
  onDrag,
  onPick,
}: {
  item: LicenceItem
  label: string
  isSoon?: boolean
  isUnused?: boolean
  onDrag: OnDrag
  onPick: (item: LicenceItem) => void
}) {
  const [isHeld, setIsHeld] = useState(false)
  const isWhole = 'licence' in item
  return (
    <li>
      {/* Pas un <button> : Firefox ne laisse pas glisser les boutons */}
      <div
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        onClick={() => onPick(item)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          onPick(item)
        }}
        {...dragProps({ item }, (dragged) => {
          setIsHeld(dragged !== null)
          onDrag(dragged)
        })}
        className={`flex min-h-10 cursor-grab items-center gap-2.5 rounded-lg border px-3 py-1.5 text-sm select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
          isWhole
            ? 'border-[#a9c1e2] bg-[var(--color-primary-light)] font-semibold text-[var(--color-brand-navy)]'
            : `bg-white hover:bg-[var(--color-primary-light)] ${isUnused ? 'border-dashed border-[#c98a5c]' : 'border-[#c3cddd]'}`
        } ${isHeld ? 'opacity-40' : ''}`}
      >
        <Grip />
        <span className="min-w-0 flex-1 break-words">{label}</span>
        {isSoon && <SoonTag />}
      </div>
    </li>
  )
}
