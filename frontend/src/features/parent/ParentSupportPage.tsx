import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ParentSupportStatus } from '../../api/types/parent'
import { Alert, Button, StatusText, type StatusTone } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'
import type { SchoolSettingsDto } from '../../api/types/schoolSettings'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import {
  useCreateParentSupportMutation,
  useParentChildrenQuery,
  useParentSupportMessagesQuery,
} from './hooks'
import { ParentSheet, SheetLoading, SheetSection, SheetTitle } from './ParentSheet'

const SUPPORT_STATUS: Record<ParentSupportStatus, { label: string; tone: StatusTone }> = {
  OPEN: { label: 'Envoyée', tone: 'warning' },
  IN_PROGRESS: { label: 'En cours', tone: 'info' },
  RESOLVED: { label: 'Résolue', tone: 'success' },
}

function SchoolContact({ settings }: { settings?: SchoolSettingsDto }) {
  if (!settings || !(settings.phone || settings.email || settings.address || settings.head_name)) {
    return null
  }
  return (
    <address className="mt-3 space-y-0.5 text-sm not-italic">
      {settings.head_name && (
        <p>
          {settings.head_title} : {settings.head_name}
        </p>
      )}
      {settings.address && (
        <p>
          {settings.address}, {settings.city}
        </p>
      )}
      <p className="flex flex-wrap gap-x-5">
        {settings.phone && (
          <a href={`tel:${settings.phone.replace(/ /g, '')}`} className="text-action py-2 text-[var(--color-action)]">
            {settings.phone}
          </a>
        )}
        {settings.email && (
          <a href={`mailto:${settings.email}`} className="text-action py-2 text-[var(--color-action)]">
            {settings.email}
          </a>
        )}
      </p>
    </address>
  )
}

export function ParentSupportPage() {
  const { data: settings } = useSchoolSettingsQuery()
  const childrenQuery = useParentChildrenQuery()
  const messagesQuery = useParentSupportMessagesQuery()
  const createMutation = useCreateParentSupportMutation()

  const [studentId, setStudentId] = useState('')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    setFormError(null)
    setFieldErrors({})

    try {
      await createMutation.mutateAsync({
        student: studentId || null,
        subject: subject.trim(),
        description: description.trim(),
      })
      setSubject('')
      setDescription('')
      setFeedback('Votre demande d’assistance a bien été transmise à l’établissement.')
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  const childrenList = childrenQuery.data?.results ?? []
  const messages = messagesQuery.data?.results ?? []

  return (
    <ParentSheet margin>
      <SheetTitle note="Une question, une absence à signaler ? L’administration vous répond ici.">
        Écrire à l’école
      </SheetTitle>

      <SchoolContact settings={settings} />

      {settings?.parents_can_write === false ? (
        <p className="mt-4 text-sm">
          L’école ne reçoit pas de messages dans l’application. Contactez-la directement.
        </p>
      ) : (
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {feedback && (
          <Alert variant="success" onClose={() => setFeedback(null)}>
            {feedback}
          </Alert>
        )}
        {formError && <Alert variant="danger">{formError}</Alert>}

        {childrenList.length > 0 && (
          <div>
            <label htmlFor="support-student" className="block text-sm font-medium">
              Au sujet de
            </label>
            <select
              id="support-student"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="writing-line min-h-11 w-full text-base"
            >
              <option value="">Demande générale</option>
              {childrenList.map((c) => (
                <option key={c.student_id} value={c.student_id}>
                  {c.first_name} {c.last_name} ({c.classroom_name})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="support-subject" className="block text-sm font-medium">
            Objet
          </label>
          <input
            id="support-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-invalid={fieldErrors.subject ? true : undefined}
            aria-describedby={fieldErrors.subject ? 'support-subject-error' : undefined}
            required
            className="writing-line min-h-11 w-full text-base"
          />
          {fieldErrors.subject && (
            <p id="support-subject-error" className="mt-1 text-sm text-[var(--color-danger)]">
              {fieldErrors.subject}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="support-description" className="block text-sm font-medium">
            Votre message
          </label>
          <textarea
            id="support-description"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-invalid={fieldErrors.description ? true : undefined}
            aria-describedby={fieldErrors.description ? 'support-description-error' : undefined}
            required
            className="writing-lines w-full text-base"
          />
          {fieldErrors.description && (
            <p id="support-description-error" className="mt-1 text-sm text-[var(--color-danger)]">
              {fieldErrors.description}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" isLoading={createMutation.isPending}>
          Envoyer la demande
        </Button>
      </form>
      )}

      <SheetSection title="Mes demandes">
        {messagesQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(messagesQuery.error)}</Alert>
        ) : messagesQuery.isLoading ? (
          <SheetLoading>Chargement de vos demandes...</SheetLoading>
        ) : messages.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Vous n’avez encore rien écrit à l’école.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-ruling)]">
            {messages.map((msg) => {
              const status = SUPPORT_STATUS[msg.status]
              return (
                <li key={msg.id} className="py-4 first:pt-1">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {formatDateFr(msg.created_at)}
                      {msg.student_name && ` · ${msg.student_name}`}
                    </p>
                    <StatusText tone={status.tone}>{status.label}</StatusText>
                  </div>
                  <h3 className="mt-1 text-base font-bold">{msg.subject}</h3>
                  <p className="text-sm whitespace-pre-line">{msg.description}</p>
                  {msg.school_reply && (
                    <div className="mt-3 ml-4 text-sm text-[var(--color-primary)]">
                      <p className="font-cursive text-base leading-relaxed">Réponse de l’école</p>
                      <p className="whitespace-pre-line">{msg.school_reply}</p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </SheetSection>
    </ParentSheet>
  )
}
