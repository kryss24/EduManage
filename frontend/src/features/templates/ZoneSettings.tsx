import { useId } from 'react'
import { zoneInfo } from '../../config/documentZones'
import { CheckField, NumberField } from './fields'
import { FIELD } from './fieldStyle'
import { MarksSettings } from './MarksSettings'
import type { Paper } from './sheetStyle'
import { SMALLEST_QR, isPicture, moveTo, resizeTo, type DraftZone } from './zones'

interface ZoneSettingsProps {
  zone: DraftZone
  paper: Paper
  onChange: (zone: DraftZone) => void
  onRemove: () => void
}

const SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36]
const LINES = {
  left: 'M3 5h14M3 10h8M3 15h11',
  center: 'M3 5h14M6 10h8M4.5 15h11',
  right: 'M3 5h14M9 10h8M6 15h11',
}
const ALIGNMENTS = { left: 'À gauche', center: 'Au centre', right: 'À droite' }

/** À droite : réglages de la zone choisie. */
export function ZoneSettings({ zone, paper, onChange, onRemove }: ZoneSettingsProps) {
  if (zone.key === 'qr_code') {
    return <QrSettings zone={zone} paper={paper} onChange={onChange} onRemove={onRemove} />
  }
  const hasText = zone.key !== 'mask' && !isPicture(zone.key)
  return (
    <section aria-labelledby="zone-title" className="space-y-5">
      <div className="border-b border-[var(--color-border)] pb-3">
        <p className="text-sm text-[var(--color-text-muted)]">Zone choisie</p>
        <h2 id="zone-title" className="text-lg font-semibold text-[var(--color-primary)]">
          {zoneInfo(zone.key).label}
        </h2>
      </div>
      {hasText && <TextSettings zone={zone} onChange={onChange} />}
      {zone.columns && <MarksSettings zone={zone} paper={paper} onChange={onChange} />}
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Position et taille (mm)</legend>
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField
            label="Depuis la gauche"
            value={zone.x}
            onChange={(x) => onChange(moveTo(zone, x, zone.y, paper))}
          />
          <NumberField
            label="Depuis le haut"
            value={zone.y}
            onChange={(y) => onChange(moveTo(zone, zone.x, y, paper))}
          />
          <NumberField
            label="Largeur"
            value={zone.width}
            onChange={(width) => onChange(resizeTo(zone, { ...zone, width }, paper))}
          />
          <NumberField
            label="Hauteur"
            value={zone.height}
            onChange={(height) => onChange(resizeTo(zone, { ...zone, height }, paper))}
          />
        </div>
      </fieldset>
      {zone.key !== 'mask' && (
        <CheckField
          label="Effacer ce qui est écrit dessous"
          checked={zone.cover !== null}
          onChange={(checked) => onChange({ ...zone, cover: checked ? '#ffffff' : null })}
        />
      )}
      <button
        type="button"
        onClick={onRemove}
        className="min-h-11 w-full cursor-pointer rounded-lg text-sm font-medium text-[var(--color-red-ink)] hover:bg-[var(--color-danger-light)] focus-visible:outline-2 focus-visible:outline-[var(--color-red-ink)]"
      >
        Retirer cette zone
      </button>
    </section>
  )
}

function QrSettings({ zone, paper, onChange, onRemove }: ZoneSettingsProps) {
  return (
    <section aria-labelledby="zone-title" className="space-y-5">
      <h2 id="zone-title" className="text-lg font-semibold text-[var(--color-primary)]">
        {zoneInfo(zone.key).label}
      </h2>
      <div>
        <NumberField
          label="Taille (mm)"
          value={zone.width}
          onChange={(side) =>
            onChange(resizeTo(zone, { ...zone, width: side, height: side }, paper))
          }
        />
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          Au moins {SMALLEST_QR} mm pour être lu par tous les téléphones.
        </p>
      </div>
      <p className="text-sm text-[var(--color-text-muted)]">
        Le fond blanc autour du QR est ajouté automatiquement.
      </p>
      <button
        type="button"
        onClick={onRemove}
        className="min-h-11 w-full cursor-pointer rounded-lg text-sm font-medium text-[var(--color-red-ink)] hover:bg-[var(--color-danger-light)] focus-visible:outline-2 focus-visible:outline-[var(--color-red-ink)]"
      >
        Retirer du modèle
      </button>
    </section>
  )
}

function TextSettings({ zone, onChange }: Pick<ZoneSettingsProps, 'zone' | 'onChange'>) {
  const id = useId()
  const sizes = SIZES.includes(zone.size) ? SIZES : [...SIZES, zone.size].sort((a, b) => a - b)
  return (
    <>
      <div>
        <label htmlFor={`${id}-size`} className="mb-2 block text-sm font-medium">
          Taille du texte et style
        </label>
        <div className="flex gap-2">
          <select
            id={`${id}-size`}
            value={zone.size}
            onChange={(event) => onChange({ ...zone, size: Number(event.target.value) })}
            className={FIELD}
          >
            {sizes.map((size) => (
              <option key={size} value={size}>
                {size} pt
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Gras"
            aria-pressed={zone.bold}
            onClick={() => onChange({ ...zone, bold: !zone.bold })}
            className={`size-10 shrink-0 cursor-pointer rounded-lg border font-bold ${
              zone.bold
                ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                : 'border-[var(--color-border)] text-[var(--color-text-muted)]'
            }`}
          >
            G
          </button>
        </div>
      </div>
      {zone.key !== 'marks' && (
        <div role="group" aria-label="Alignement">
          <p className="mb-2 text-sm font-medium">Alignement</p>
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-1">
            {(Object.keys(LINES) as (keyof typeof LINES)[]).map((align) => (
              <button
                key={align}
                type="button"
                aria-label={ALIGNMENTS[align]}
                aria-pressed={zone.align === align}
                onClick={() => onChange({ ...zone, align })}
                className={`flex h-9 cursor-pointer items-center justify-center rounded ${
                  zone.align === align
                    ? 'bg-white text-[var(--color-primary)] shadow-sm'
                    : 'text-[var(--color-text-muted)]'
                }`}
              >
                <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
                  <path d={LINES[align]} stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <label htmlFor={`${id}-color`} className="mb-2 block text-sm font-medium">
          Couleur du texte
        </label>
        <div className={`${FIELD} flex items-center gap-2.5`}>
          <input
            id={`${id}-color`}
            type="color"
            value={zone.color}
            onChange={(event) => onChange({ ...zone, color: event.target.value.toLowerCase() })}
            className="size-6 cursor-pointer"
          />
          <span>{zone.color}</span>
        </div>
      </div>
    </>
  )
}
