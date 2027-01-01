import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { SchoolNoticeDto } from '../../api/types/schoolNotices'
import { Alert, Button, Input, Modal } from '../../components/ui'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { FIELD_CLASS } from '../settings/SettingFields'
import { useStudentsQuery } from '../students/hooks'
import { useSchoolNoticeMutations } from './hooks'

const MAX_LENGTH = 300

interface NoticeFormProps {
  notice: SchoolNoticeDto | null
  isDirection: boolean
  onClose: () => void
  onSaved: (notice: SchoolNoticeDto) => void
}

export function NoticeForm({ notice, isDirection, onClose, onSaved }: NoticeFormProps) {
  const { saveNotice } = useSchoolNoticeMutations()
  const { activeYear } = useAcademicContext()
  const classrooms = useClassroomsQuery({
    academic_year: activeYear?.id,
    page_size: 100,
    ordering: 'level__order',
  })
  const [message, setMessage] = useState(notice?.message ?? '')
  const [classroom, setClassroom] = useState(notice?.classroom ?? '')
  const [student, setStudent] = useState(notice?.student ?? '')
  const [visibleUntil, setVisibleUntil] = useState(notice?.visible_until ?? '')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setFieldErrors({})
    try {
      const saved = await saveNotice.mutateAsync({
        id: notice?.id ?? null,
        payload: {
          message: message.trim(),
          classroom: classroom || null,
          student: student || null,
          visible_until: visibleUntil || null,
        },
      })
      onSaved(saved)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setError(getHumanErrorMessage(err))
    }
  }

  // Une classe d'une année passée reste choisie si le mot la visait déjà
  const options = (classrooms.data?.results ?? []).filter(
    (c) => c.id === notice?.classroom || c.academic_year === activeYear?.id,
  )

  return (
    <Modal isOpen onClose={onClose} title={notice ? 'Modifier le mot' : 'Écrire un mot'}>
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        {error && <Alert variant="danger">{error}</Alert>}
        <div>
          <label htmlFor="notice-message" className="mb-1 block text-sm font-medium">
            Message
          </label>
          <textarea
            id="notice-message"
            rows={4}
            required
            maxLength={MAX_LENGTH}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            aria-invalid={fieldErrors.message ? true : undefined}
            aria-describedby="notice-count"
            className={FIELD_CLASS}
          />
          <p id="notice-count" className="text-right text-xs text-[var(--color-text-muted)]">
            {message.length} / {MAX_LENGTH}
          </p>
          {fieldErrors.message && (
            <p className="text-sm text-[var(--color-danger)]">{fieldErrors.message}</p>
          )}
        </div>
        <div>
          <label htmlFor="notice-classroom" className="mb-1 block text-sm font-medium">
            Classe
          </label>
          <select
            id="notice-classroom"
            value={classroom}
            required={!isDirection}
            onChange={(event) => {
              setClassroom(event.target.value)
              setStudent('')
            }}
            className={FIELD_CLASS}
          >
            <option value="">{isDirection ? 'Toute l’école' : 'Choisir une classe'}</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {fieldErrors.classroom && (
            <p className="text-sm text-[var(--color-danger)]">{fieldErrors.classroom}</p>
          )}
        </div>
        {classroom && <StudentSelect classroom={classroom} value={student} onChange={setStudent} />}
        {fieldErrors.student && (
          <p className="text-sm text-[var(--color-danger)]">{fieldErrors.student}</p>
        )}
        <Input
          label="Dernier jour d’affichage (facultatif)"
          type="date"
          value={visibleUntil}
          onChange={(event) => setVisibleUntil(event.target.value)}
          error={fieldErrors.visible_until}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" isLoading={saveNotice.isPending}>
            {!isDirection ? 'Envoyer à la direction' : notice ? 'Enregistrer' : 'Publier'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function StudentSelect({
  classroom,
  value,
  onChange,
}: {
  classroom: string
  value: string
  onChange: (student: string) => void
}) {
  const query = useStudentsQuery({ classroom, page_size: 100, ordering: 'last_name' })
  return (
    <div>
      <label htmlFor="notice-student" className="mb-1 block text-sm font-medium">
        Destinataires
      </label>
      <select
        id="notice-student"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={FIELD_CLASS}
      >
        <option value="">Tous les parents de la classe</option>
        {(query.data?.results ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            Parents de {s.last_name} {s.first_name}
          </option>
        ))}
      </select>
      {query.isError && (
        <p className="text-sm text-[var(--color-danger)]">
          La liste des élèves n’a pas pu être chargée.
        </p>
      )}
    </div>
  )
}
