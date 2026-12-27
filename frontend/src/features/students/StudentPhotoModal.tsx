import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert, Button, Modal, PersonAvatar } from '../../components/ui'
import { validateStudentImageFile } from '../../utils/imageValidation'
import { useStudentMutations } from './hooks'

export interface StudentPhotoModalProps {
  isOpen: boolean
  onClose: () => void
  student: {
    id: string
    first_name: string
    last_name: string
    photo_url: string | null
    photo_refused?: boolean
  } | null
  onUpdated?: (message: string) => void
}

function StudentPhotoBody({
  student,
  onClose,
  onUpdated,
}: {
  student: NonNullable<StudentPhotoModalProps['student']>
  onClose: () => void
  onUpdated?: (message: string) => void
}) {
  const { uploadPhoto, deletePhoto } = useStudentMutations()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const processFile = async (file: File | undefined) => {
    setError(null)
    if (!file) return

    const check = await validateStudentImageFile(file)
    if (!check.valid) {
      setSelectedFile(null)
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return null
      })
      setError(check.message)
      return
    }

    const nextUrl = URL.createObjectURL(file)
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return nextUrl
    })
    setSelectedFile(file)
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void processFile(event.target.files?.[0])
  }

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setDragging(false)
    void processFile(event.dataTransfer.files?.[0])
  }

  const handleUpload = async () => {
    if (!selectedFile) return
    setError(null)
    try {
      await uploadPhoto.mutateAsync({ id: student.id, file: selectedFile })
      onUpdated?.(`La photo de ${student.first_name} ${student.last_name} a été enregistrée.`)
      onClose()
    } catch (err) {
      setError(getHumanErrorMessage(err))
    }
  }

  const handleRemove = async () => {
    setError(null)
    try {
      await deletePhoto.mutateAsync(student.id)
      onUpdated?.(`La photo de ${student.first_name} ${student.last_name} a été supprimée.`)
      onClose()
    } catch (err) {
      setError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="flex items-center gap-4">
        <PersonAvatar
          firstName={student.first_name}
          lastName={student.last_name}
          photoUrl={previewUrl ?? student.photo_url}
          size="lg"
        />
        <div className="text-xs text-[var(--color-text-muted)] space-y-1">
          <p className="font-medium text-[var(--color-text)]">
            {selectedFile ? 'Aperçu de la nouvelle photo' : 'Photo actuelle'}
          </p>
          <p>Formats acceptés : PNG ou JPG uniquement · Taille max : 2 Mo.</p>
        </div>
      </div>

      <label
        htmlFor="student-photo-input"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
          dragging
            ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
            : 'border-[var(--color-border)] hover:border-[var(--color-primary)] bg-[var(--color-bg)]'
        }`}
      >
        <span className="text-sm font-medium text-[var(--color-text)]">
          Déposez une image ici ou cliquez pour parcourir
        </span>
        <span className="text-xs text-[var(--color-text-muted)] mt-1">
          PNG ou JPG · 2 Mo maximum
        </span>
        <input
          id="student-photo-input"
          type="file"
          accept="image/png,image/jpeg"
          onChange={handleFileChange}
          className="sr-only"
        />
      </label>

      {selectedFile && (
        <p className="text-xs text-[var(--color-text-muted)]">
          Fichier sélectionné : <strong>{selectedFile.name}</strong> (
          {Math.max(1, Math.round(selectedFile.size / 1024))} Ko)
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--color-border)]">
        <div>
          {student.photo_url && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={deletePhoto.isPending}
              onClick={handleRemove}
            >
              Supprimer la photo
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            type="button"
            disabled={!selectedFile}
            isLoading={uploadPhoto.isPending}
            onClick={handleUpload}
          >
            Enregistrer la photo
          </Button>
        </div>
      </div>
    </div>
  )
}

export function StudentPhotoModal({
  isOpen,
  onClose,
  student,
  onUpdated,
}: StudentPhotoModalProps) {
  return (
    <Modal
      isOpen={isOpen && Boolean(student)}
      onClose={onClose}
      title={student ? `Photo de ${student.first_name} ${student.last_name}` : 'Photo'}
    >
      {isOpen && student?.photo_refused && (
        <Alert variant="info" title="Photo refusée par un parent">
          Le parent peut changer d’avis depuis son profil.
        </Alert>
      )}
      {isOpen && student && !student.photo_refused && (
        <StudentPhotoBody
          key={student.id}
          student={student}
          onClose={onClose}
          onUpdated={onUpdated}
        />
      )}
    </Modal>
  )
}
