import { Link } from 'react-router-dom'
import type { HonorRollDto, HonorRollEntryDto } from '../../api/types/honorRolls'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import { useSchoolContent } from '../templates/useSchoolContent'
import { useHonorRollDesign } from './design'
import { HonorRollSheet } from './HonorRollSheet'

/** À droite : le document de l'élève choisi. */
export function HonorRollPreview({ roll, entry }: { roll: HonorRollDto; entry: HonorRollEntryDto }) {
  const design = useHonorRollDesign()
  const school = useSchoolContent()
  const city = useSchoolSettingsQuery().data?.city ?? ''
  const photo = useProtectedImage(entry.photo_url)
  const isLandscape = design.paper.width > design.paper.height
  return (
    <section
      aria-labelledby="preview-title"
      className="space-y-4 self-start rounded-xl border border-[var(--color-border)] bg-white p-5 xl:sticky xl:top-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="preview-title" className="text-lg font-semibold">
          Aperçu
        </h2>
        <span className="text-sm text-[var(--color-text-muted)]">
          Format A4 {isLandscape ? 'paysage' : 'portrait'}
        </span>
      </div>
      <HonorRollSheet
        design={design}
        school={school}
        pupil={{
          name: `${entry.first_name} ${entry.last_name}`,
          matricule: entry.matricule,
          classroom: roll.classroom_name,
          year: roll.academic_year_label,
          average: entry.average,
          rank: entry.rank,
          classSize: roll.class_size,
          period: roll.period,
          city,
          photo,
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-[var(--color-text-muted)]">
          Modèle utilisé :{' '}
          <strong className="font-medium text-[var(--color-text)]">{design.name}</strong>
        </span>
        <Link to="/settings?tab=templates" className="text-action text-[var(--color-primary)]">
          Changer de modèle
        </Link>
      </div>
    </section>
  )
}
