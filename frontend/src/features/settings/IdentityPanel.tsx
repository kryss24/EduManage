import { getHumanErrorMessage } from '../../api/errors'
import type { SchoolImagesDto } from '../../api/types/schoolSettings'
import { Alert } from '../../components/ui'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { useAcademicContext } from '../academics/academicContextStore'
import { SchoolImageRow } from './SchoolImageRow'
import { useSchoolImagesQuery } from './schoolImagesHooks'

/** Logo, cachet et signature, avec l'effet sur un bulletin. */
export function IdentityPanel({ schoolName }: { schoolName: string }) {
  const query = useSchoolImagesQuery()
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des images...
      </p>
    )
  }
  return <Identity images={query.data} schoolName={schoolName} />
}

function Identity({ images, schoolName }: { images: SchoolImagesDto; schoolName: string }) {
  const logo = useProtectedImage(images.logo_url)
  const stamp = useProtectedImage(images.stamp_url)
  const signature = useProtectedImage(images.signature_url)
  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="divide-y divide-[var(--color-border)] lg:col-span-7">
        <SchoolImageRow
          kind="logo"
          title="Logo"
          usage="Sur les bulletins et les reçus"
          hasImage={Boolean(images.logo_url)}
          src={logo}
          blocked={
            images.logo_allowed ? undefined : 'L’offre de votre école ne comprend pas le logo.'
          }
        />
        <SchoolImageRow
          kind="stamp"
          title="Cachet"
          usage="Sur les bulletins"
          hasImage={Boolean(images.stamp_url)}
          src={stamp}
        />
        <SchoolImageRow
          kind="signature"
          title="Signature de la direction"
          usage="Sur les bulletins"
          hasImage={Boolean(images.signature_url)}
          src={signature}
        />
      </div>
      <div className="lg:col-span-5">
        <ReportCardPreview
          schoolName={schoolName}
          logo={images.logo_allowed ? logo : null}
          stamp={stamp}
          signature={signature}
        />
      </div>
    </div>
  )
}

const SAMPLE_GRADES = [
  ['Français', '16,5'],
  ['Mathématiques', '15,0'],
  ['Sciences', '17,0'],
]

function ReportCardPreview({
  schoolName,
  logo,
  stamp,
  signature,
}: {
  schoolName: string
  logo: string | null
  stamp: string | null
  signature: string | null
}) {
  const { activeYear, currentSequence } = useAcademicContext()
  return (
    <figure>
      <figcaption className="mb-3 text-sm text-[var(--color-text-muted)]">
        Aperçu du bulletin
      </figcaption>
      <div className="rounded-xl border border-[var(--color-border)] p-4 text-xs sm:p-6">
        <div className="flex items-center gap-3 border-b border-[#c4cfde] pb-4">
          {logo && <img src={logo} alt="" className="size-10 shrink-0 object-contain" />}
          <div className="min-w-0 flex-1">
            <p className="text-base leading-snug font-semibold break-words text-[var(--color-primary)]">
              {schoolName}
            </p>
            <p>Bulletin scolaire · Séquence {currentSequence?.number ?? 1}</p>
          </div>
          <p className="shrink-0 text-[var(--color-text-muted)]">{activeYear?.label}</p>
        </div>
        <p className="flex flex-wrap gap-x-8 gap-y-1 border-b border-[var(--color-border)] py-3">
          <span>
            Élève : <strong>Moussa Diallo</strong>
          </span>
          <span>
            Classe : <strong>CM2 A</strong>
          </span>
        </p>
        <table className="mt-3 w-full">
          <thead className="text-[var(--color-text-muted)]">
            <tr className="border-b border-[#c4cfde]">
              <th scope="col" className="py-2 text-left font-medium">
                Matière
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Note
              </th>
            </tr>
          </thead>
          <tbody>
            {SAMPLE_GRADES.map(([subject, grade]) => (
              <tr key={subject} className="border-b border-[var(--color-border)] last:border-b-0">
                <td className="py-2">{subject}</td>
                <td className="py-2 text-right tabular-nums">{grade} / 20</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex items-end justify-between gap-4 border-t border-[#c4cfde] pt-5 text-center">
          <div>
            <div className="flex h-16 items-center justify-center">
              {stamp && <img src={stamp} alt="" className="size-16 object-contain" />}
            </div>
            <p className="mt-2">Cachet de l’école</p>
          </div>
          <div className="w-32">
            <div className="flex h-16 items-end justify-center border-b border-dashed border-[#8296b3] pb-1">
              {signature ? (
                <img src={signature} alt="" className="max-h-14 max-w-full object-contain" />
              ) : (
                <span className="text-[var(--color-text-muted)]">Signature</span>
              )}
            </div>
            <p className="mt-2">La direction</p>
          </div>
        </div>
      </div>
    </figure>
  )
}
