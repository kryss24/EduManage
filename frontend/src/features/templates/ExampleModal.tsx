import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadTemplateExample } from '../../api/resources/documentTemplates'
import type { DocumentTemplateDto, TemplateSide, ZoneDto } from '../../api/types/documentTemplates'
import { Alert, Button, Modal } from '../../components/ui'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { SIDE_LABELS } from '../../config/documentZones'
import { triggerBlobDownload } from '../../utils/download'
import { DocumentSheet, FilledZones } from './DocumentSheet'
import { EXAMPLE_HONOR, EXAMPLE_PUPIL } from './example'
import { useSchoolContent } from './useSchoolContent'

interface ExampleModalProps {
  template: DocumentTemplateDto
  zones: ZoneDto[]
  onClose: () => void
}

/** Le document rempli avec un élève fictif, avant de le mettre en service. */
export function ExampleModal({ template, zones, onClose }: ExampleModalProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const download = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const { blob } = await downloadTemplateExample(template.id)
      triggerBlobDownload(blob, 'exemple.pdf')
    } catch (failure) {
      setError(getHumanErrorMessage(failure))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Exemple : ${template.name}`}
      size={template.kind === 'student_card' ? 'md' : 'lg'}
      footer={
        <>
          <Button variant="secondary" isLoading={isLoading} onClick={() => void download()}>
            Télécharger le PDF
          </Button>
          <Button onClick={onClose}>Fermer</Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-[var(--color-text-muted)]">
        L’élève est fictif. Les vrais documents auront les informations de chaque élève.
      </p>
      {error && (
        <Alert variant="danger" className="mb-4">
          {error}
        </Alert>
      )}
      <div className="space-y-4">
        {template.pages.map((page) => (
          <ExamplePage key={page.side} template={template} zones={zones} side={page.side} />
        ))}
      </div>
    </Modal>
  )
}

function ExamplePage({
  template,
  zones,
  side,
}: {
  template: DocumentTemplateDto
  zones: ZoneDto[]
  side: TemplateSide
}) {
  const background = useProtectedImage(template.pages.find((page) => page.side === side)?.url)
  const school = useSchoolContent()
  const content = {
    texts: {
      ...EXAMPLE_PUPIL.texts,
      ...(template.kind === 'honor_roll' && EXAMPLE_HONOR),
      ...school.texts,
    },
    images: { ...EXAMPLE_PUPIL.images, ...school.images },
    marks: EXAMPLE_PUPIL.marks,
  }
  return (
    <figure>
      {template.pages.length > 1 && (
        <figcaption className="mb-1 text-sm text-[var(--color-text-muted)]">
          {SIDE_LABELS[side]}
        </figcaption>
      )}
      <DocumentSheet
        paper={template}
        background={background}
        className="border border-[var(--color-border)]"
      >
        <FilledZones
          zones={zones.filter((zone) => zone.side === side)}
          paper={template}
          content={content}
        />
      </DocumentSheet>
    </figure>
  )
}
