import { MARK_COLUMNS } from '../../config/documentZones'
import { CheckField, NumberField } from './fields'
import type { Paper } from './sheetStyle'
import { withColumns, type DraftZone } from './zones'

const MIN_COLUMN = 5

/** Colonnes du tableau des notes : lesquelles, et leur largeur pour tomber sur celles du document. */
export function MarksSettings({
  zone,
  paper,
  onChange,
}: {
  zone: DraftZone
  paper: Paper
  onChange: (zone: DraftZone) => void
}) {
  const columns = zone.columns ?? []
  const toggle = (key: (typeof MARK_COLUMNS)[number]['key'], isShown: boolean) => {
    const kept = MARK_COLUMNS.filter((column) =>
      column.key === key ? isShown : columns.some((c) => c.key === column.key),
    ).map(({ key: name, width }) => columns.find((c) => c.key === name) ?? { key: name, width })
    if (kept.length > 0) onChange(withColumns(zone, kept, paper))
  }
  return (
    <>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Colonnes</legend>
        {MARK_COLUMNS.map((column) => (
          <CheckField
            key={column.key}
            label={column.label}
            checked={columns.some((c) => c.key === column.key)}
            onChange={(isShown) => toggle(column.key, isShown)}
          />
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Largeur des colonnes (mm)</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {columns.map((column) => (
            <NumberField
              key={column.key}
              label={MARK_COLUMNS.find((c) => c.key === column.key)!.label}
              value={column.width}
              onChange={(width) =>
                onChange(
                  withColumns(
                    zone,
                    columns.map((c) =>
                      c.key === column.key ? { ...c, width: Math.max(MIN_COLUMN, width) } : c,
                    ),
                    paper,
                  ),
                )
              }
            />
          ))}
        </div>
      </fieldset>
      <div>
        <NumberField
          label="Hauteur d’une ligne (mm)"
          value={zone.row_height ?? 7}
          onChange={(value) =>
            onChange({ ...zone, row_height: Math.min(30, Math.max(3, Math.round(value * 10) / 10)) })
          }
        />
        <div className="mt-2">
          <CheckField
            label="Titres des colonnes"
            checked={zone.header ?? true}
            onChange={(header) => onChange({ ...zone, header })}
          />
          <CheckField
            label="Traits du tableau"
            checked={zone.borders ?? true}
            onChange={(borders) => onChange({ ...zone, borders })}
          />
        </div>
      </div>
    </>
  )
}
