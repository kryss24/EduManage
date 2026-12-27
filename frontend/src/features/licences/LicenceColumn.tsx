import { useState } from 'react'
import type { LicenceDto } from '../../api/types/licences'
import { ActionIcon } from '../../components/ui'
import { moduleInfo } from '../../config/modules'
import { allModules, inheritedModules, refusal, type LicenceItem } from './composition'
import { dragProps, type Dragged, type OnDrag } from './dragging'
import { Grip, SoonTag } from './ItemChip'

const ICON_BUTTON =
  'grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-primary-light)] hover:text-[var(--color-brand-navy)]'

interface ColumnProps {
  licence: LicenceDto
  licences: LicenceDto[]
  dragged: Dragged | null
  onDrag: OnDrag
  onDropItem: (target: LicenceDto) => void
  onRemove: (dragged: Dragged) => void
  onRename: () => void
  onDelete: () => void
}

/** Une licence : une fiche où l'on dépose des modules. */
export function LicenceColumn({
  licence,
  licences,
  dragged,
  onDrag,
  onDropItem,
  onRemove,
  onRename,
  onDelete,
}: ColumnProps) {
  const [isOver, setIsOver] = useState(false)
  const inherited = inheritedModules(licence, licences)
  const total = allModules(licence, licences).size
  const reason = dragged && refusal(licence, dragged.item, licences)
  const accepts = Boolean(dragged) && !reason

  return (
    <section
      id={`licence-${licence.id}`}
      aria-label={licence.name}
      tabIndex={-1}
      onDragOver={(event) => {
        if (!accepts) return
        event.preventDefault()
        setIsOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setIsOver(false)
        if (accepts) onDropItem(licence)
      }}
      className={`flex w-64 shrink-0 flex-col rounded-xl border bg-white shadow-sm outline-offset-2 transition-opacity ${
        isOver ? 'border-[var(--color-primary)] outline-2 outline-[var(--color-primary)]' : 'border-[#c3cddd]'
      } ${reason ? 'opacity-60' : ''}`}
    >
      <header className="flex items-start gap-1 border-b border-[#c3cddd] py-3 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h3 className="font-cursive text-lg leading-loose break-words text-[var(--color-brand-navy)]">
            {licence.name}
          </h3>
          <p className="text-sm text-[var(--color-text-muted)]">
            {total > 1 ? `${total} modules` : `${total} module`}
            {inherited.size > 0 && `, dont ${inherited.size} repris`}
          </p>
        </div>
        <button type="button" onClick={onRename} aria-label={`Renommer ${licence.name}`} className={ICON_BUTTON}>
          <ActionIcon name="edit" />
        </button>
        <button type="button" onClick={onDelete} aria-label={`Supprimer ${licence.name}`} className={ICON_BUTTON}>
          <ActionIcon name="delete" />
        </button>
      </header>

      <div className="flex flex-1 flex-col gap-2 p-3">
        {licence.includes.map((id) => {
          const source = licences.find((item) => item.id === id)
          return (
            source && (
              <IncludedLicence
                key={id}
                source={source}
                licences={licences}
                dragged={{ item: { licence: id }, from: licence.id }}
                onDrag={onDrag}
                onRemove={onRemove}
              />
            )
          )
        })}
        <ul className="space-y-1.5" aria-label={`Modules de ${licence.name}`}>
          {licence.modules.map((key) => {
            const item: LicenceItem = { module: key }
            const { label, soon } = moduleInfo(key)
            const also = inherited.get(key)
            return (
              <li
                key={key}
                {...dragProps({ item, from: licence.id }, onDrag)}
                className="flex min-h-10 cursor-grab items-center gap-2.5 rounded-lg border border-[#c3cddd] bg-white pl-3 text-sm"
              >
                <Grip />
                <span className="min-w-0 flex-1 py-1.5 break-words">
                  {label}
                  {also && (
                    <span className="block text-xs text-[var(--color-text-muted)]">
                      Aussi dans {also.name}
                    </span>
                  )}
                </span>
                {soon && <SoonTag />}
                <RemoveButton label={label} onClick={() => onRemove({ item, from: licence.id })} />
              </li>
            )
          })}
        </ul>
        <p
          className={`mt-auto grid min-h-14 flex-1 place-items-center rounded-lg border-2 border-dashed px-3 py-2 text-center text-sm ${
            accepts
              ? 'border-[var(--color-primary)] font-semibold text-[var(--color-primary)]'
              : 'border-[#d5dce8] text-[var(--color-text-muted)]'
          }`}
        >
          {reason ?? (accepts ? 'Déposer ici' : total === 0 ? 'Glissez un premier module ici' : '')}
        </p>
      </div>
    </section>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Retirer ${label}`} className={ICON_BUTTON}>
      <ActionIcon name="add" className="h-4 w-4 rotate-45" />
    </button>
  )
}

/** « Contient tout de X », avec le détail à ouvrir. */
function IncludedLicence({
  source,
  licences,
  dragged,
  onDrag,
  onRemove,
}: {
  source: LicenceDto
  licences: LicenceDto[]
  dragged: Dragged
  onDrag: OnDrag
  onRemove: (dragged: Dragged) => void
}) {
  const label = `Contient tout de ${source.name}`
  const modules = [...allModules(source, licences)]
  return (
    <div
      {...dragProps(dragged, onDrag)}
      className="cursor-grab rounded-lg border border-[#a9c1e2] bg-[var(--color-primary-light)] text-sm text-[var(--color-brand-navy)]"
    >
      <div className="flex min-h-11 items-center gap-2.5 pl-3">
        <Grip />
        <span className="min-w-0 flex-1 py-1.5 font-semibold break-words">{label}</span>
        <RemoveButton label={label} onClick={() => onRemove(dragged)} />
      </div>
      <details className="border-t border-[#c5d6ec] px-3 py-2">
        <summary className="cursor-pointer">Voir les {modules.length} modules repris</summary>
        <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
          {modules.map((key) => (
            <li key={key}>{moduleInfo(key).label}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}
