import { DocumentSheet, FilledZones, type SheetContent } from '../templates/DocumentSheet'
import { pupilContent, standardZones, type HonoredPupil, type HonorRollDesign } from './design'

interface HonorRollSheetProps {
  design: HonorRollDesign
  school: SheetContent
  pupil: HonoredPupil
}

/** Le document d'un élève, comme il sera imprimé. */
export function HonorRollSheet({ design, school, pupil }: HonorRollSheetProps) {
  const isStandard = design.templateId === null
  const zones = isStandard ? standardZones(Boolean(pupil.photo)) : design.zones
  return (
    <DocumentSheet
      paper={design.paper}
      background={design.background}
      className="border border-[var(--color-border)]"
    >
      {isStandard && <StandardLines />}
      <FilledZones
        zones={zones}
        paper={design.paper}
        content={pupilContent(pupil, school, isStandard)}
      />
    </DocumentSheet>
  )
}

function StandardLines() {
  return (
    <svg viewBox="0 0 297 210" className="absolute inset-0 size-full" aria-hidden="true">
      <path d="M9 9h279v192H9zM11 11h275v188H11z" fill="none" stroke="#032b61" strokeWidth="0.3" />
      <path d="M22 43h253M22 157h253" stroke="#dbe5f2" strokeWidth="0.3" />
      <path d="M123.5 186h50" stroke="#a9b8cf" strokeWidth="0.3" strokeDasharray="0.6 1" />
      <g textAnchor="middle">
        <text x="148.5" y="68" className="font-cursive" fontSize="12" fill="#032b61">
          Tableau d’honneur
        </text>
        <g fill="#5b6472">
          <text x="148.5" y="82" fontSize="5">
            décerné à
          </text>
          <g fontSize="3.9">
            <text x="148.5" y="165">
              L’enseignant
            </text>
            <text x="235" y="165">
              La direction
            </text>
          </g>
        </g>
      </g>
    </svg>
  )
}
