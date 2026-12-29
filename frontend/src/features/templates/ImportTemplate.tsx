import { useId, useState, type ChangeEvent, type DragEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { DocumentKind, DocumentTemplateDto } from '../../api/types/documentTemplates'
import { KIND_LABELS } from '../../config/documentZones'
import { useTemplateMutations } from './hooks'

const MAX_BYTES = 4 * 1024 * 1024
const MAX_FILES: Record<DocumentKind, number> = { report_card: 1, student_card: 2 }

function refusal(kind: DocumentKind, files: File[]): string | null {
  if (files.length > MAX_FILES[kind]) {
    return kind === 'report_card'
      ? 'Choisissez un seul fichier pour le bulletin.'
      : 'Choisissez deux fichiers au plus : le recto, puis le verso.'
  }
  if (files.some((file) => !/\.(pdf|png|jpe?g)$/i.test(file.name))) {
    return 'Choisissez un PDF, ou une image PNG ou JPG.'
  }
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_BYTES) {
    return 'Le document dépasse 4 Mo.'
  }
  return null
}

/** Document vierge ou déjà rempli : les caches effacent ce qui doit l'être. */
export function ImportTemplate({
  onImported,
}: {
  onImported: (template: DocumentTemplateDto) => void
}) {
  const titleId = useId()
  const { importFiles } = useTemplateMutations()
  const [error, setError] = useState<string | null>(null)

  const send = (kind: DocumentKind, list: FileList | null) => {
    const files = [...(list ?? [])]
    if (files.length === 0 || importFiles.isPending) return
    const problem = refusal(kind, files)
    setError(problem)
    if (problem) return
    importFiles.mutate(
      { kind, files },
      { onSuccess: onImported, onError: (failure) => setError(getHumanErrorMessage(failure)) },
    )
  }

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-dashed border-[#8296b3] bg-[var(--color-bg)] px-4 py-6 text-center"
    >
      <h3 id={titleId} className="text-lg font-semibold">
        Importer un modèle
      </h3>
      <p className="mx-auto mt-1 mb-4 max-w-lg text-sm text-[var(--color-text-muted)]">
        PDF ou image, 4 Mo au plus. Le document peut être vierge ou déjà rempli : vous effacerez les
        anciennes informations à l’étape suivante.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        {(Object.keys(KIND_LABELS) as DocumentKind[]).map((kind) => (
          <ImportButton
            key={kind}
            kind={kind}
            isSending={importFiles.isPending && importFiles.variables.kind === kind}
            onFiles={(files) => send(kind, files)}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </section>
  )
}

function ImportButton({
  kind,
  isSending,
  onFiles,
}: {
  kind: DocumentKind
  isSending: boolean
  onFiles: (files: FileList | null) => void
}) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onFiles(event.target.files)
    // Permet de choisir à nouveau le même fichier après une erreur
    event.target.value = ''
  }
  const handleDrop = (event: DragEvent) => {
    event.preventDefault()
    onFiles(event.dataTransfer.files)
  }
  return (
    <label
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
      className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-[var(--color-border)] bg-white px-5 text-sm font-medium text-[var(--color-primary)] hover:border-[var(--color-primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--color-primary)]"
    >
      {isSending ? 'Envoi...' : KIND_LABELS[kind]}
      <input
        type="file"
        accept="application/pdf,image/png,image/jpeg"
        multiple={kind === 'student_card'}
        aria-label={`Importer : ${KIND_LABELS[kind]}`}
        onChange={handleChange}
        className="sr-only"
      />
    </label>
  )
}
