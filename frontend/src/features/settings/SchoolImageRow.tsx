import { useId, useState, type ChangeEvent, type DragEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SchoolImageKind } from '../../api/types/schoolSettings'
import { Button, Modal } from '../../components/ui'
import { validateStudentImageFile } from '../../utils/imageValidation'
import { useSchoolImageMutations } from './schoolImagesHooks'

interface SchoolImageRowProps {
  kind: SchoolImageKind
  title: string
  usage: string
  hasImage: boolean
  /** Vide le temps que l'image protégée soit téléchargée. */
  src: string | null
  /** Pourquoi cette image ne peut pas être envoyée. */
  blocked?: string
}

const OUTLINED =
  'inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-[var(--color-border)] px-4 text-sm font-medium hover:bg-[var(--color-surface-muted)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]'

export function SchoolImageRow(props: SchoolImageRowProps) {
  const { kind, title, usage, hasImage, src, blocked } = props
  const titleId = useId()
  const { upload, remove } = useSchoolImageMutations(kind)
  const [error, setError] = useState<string | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)

  const send = async (file: File | undefined) => {
    if (!file || upload.isPending) return
    setError(null)
    const check = await validateStudentImageFile(file, 'L’image')
    if (!check.valid) return setError(check.message)
    upload.mutate(file, { onError: (failure) => setError(getHumanErrorMessage(failure)) })
  }

  const handleRemove = () => {
    setError(null)
    remove.mutate(undefined, {
      onError: (failure) => setError(getHumanErrorMessage(failure)),
      onSettled: () => setIsConfirming(false),
    })
  }

  return (
    <section aria-labelledby={titleId} className="py-5 first:pt-0">
      {hasImage ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="squared-paper flex size-24 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] p-2">
            {src && <img src={src} alt={title} className="max-h-full max-w-full object-contain" />}
          </div>
          <div className="min-w-0 flex-1 basis-40">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <p className="text-sm text-[var(--color-text-muted)]">{blocked ?? usage}</p>
          </div>
          <div className="flex gap-2">
            {!blocked && (
              <label className={OUTLINED}>
                {upload.isPending ? 'Envoi...' : 'Remplacer'}
                <FileInput label={`Remplacer : ${title}`} onFile={send} />
              </label>
            )}
            <button
              type="button"
              aria-label={`Retirer : ${title}`}
              onClick={() => setIsConfirming(true)}
              className={`${OUTLINED} text-[var(--color-red-ink)]`}
            >
              Retirer
            </button>
          </div>
        </div>
      ) : (
        <>
          <h2 id={titleId} className="mb-3 text-lg font-semibold">
            {title}
          </h2>
          {blocked ? (
            <p className="text-sm text-[var(--color-text-muted)]">{blocked}</p>
          ) : (
            <DropArea title={title} isSending={upload.isPending} onFile={send} />
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
      <Modal
        isOpen={isConfirming}
        onClose={() => setIsConfirming(false)}
        title={`Retirer : ${title}`}
      >
        <p className="text-sm">
          Les prochains documents seront imprimés sans cette image. Vous pourrez en envoyer une
          autre à tout moment.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setIsConfirming(false)}>
            Annuler
          </Button>
          <Button variant="danger" isLoading={remove.isPending} onClick={handleRemove}>
            Retirer l’image
          </Button>
        </div>
      </Modal>
    </section>
  )
}

function FileInput({ label, onFile }: { label: string; onFile: (file?: File) => void }) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onFile(event.target.files?.[0])
    // Permet de choisir à nouveau le même fichier après une erreur
    event.target.value = ''
  }
  return (
    <input
      type="file"
      accept="image/png,image/jpeg"
      aria-label={label}
      onChange={handleChange}
      className="sr-only"
    />
  )
}

function DropArea({
  title,
  isSending,
  onFile,
}: {
  title: string
  isSending: boolean
  onFile: (file?: File) => void
}) {
  const [isOver, setIsOver] = useState(false)
  const handleDrop = (event: DragEvent) => {
    event.preventDefault()
    setIsOver(false)
    onFile(event.dataTransfer.files[0])
  }
  return (
    <label
      onDragOver={(event) => {
        event.preventDefault()
        setIsOver(true)
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={handleDrop}
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-[#8296b3] px-4 py-7 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--color-primary)] ${
        isOver ? 'bg-[var(--color-primary-light)]' : 'bg-[var(--color-bg)]'
      }`}
    >
      <span className="text-sm font-medium text-[var(--color-primary)]">
        {isSending ? 'Envoi de l’image...' : 'Glissez une image ou choisissez un fichier'}
      </span>
      <span className="text-xs text-[var(--color-text-muted)]">PNG ou JPEG, 2 Mo au plus</span>
      <FileInput label={`Choisir un fichier : ${title}`} onFile={onFile} />
    </label>
  )
}
