import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ParentSupportStatus } from '../../api/types/parent'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
} from '../../components/ui'
import { formatDateTimeFr } from '../../utils/formatters'
import {
  useCreateParentSupportMutation,
  useParentChildrenQuery,
  useParentSupportMessagesQuery,
} from './hooks'

const SUPPORT_STATUS_META: Record<
  ParentSupportStatus,
  { label: string; variant: 'warning' | 'info' | 'success' }
> = {
  OPEN: { label: 'Ouverte', variant: 'warning' },
  IN_PROGRESS: { label: 'En cours', variant: 'info' },
  RESOLVED: { label: 'Résolue', variant: 'success' },
}

export function ParentSupportPage() {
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
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[var(--color-text)]">Assistance</h1>
        <p className="text-xs text-[var(--color-text-muted)]">
          Adressez une question ou signalement à l’administration de l’école.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Nouvelle demande</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            {feedback && (
              <Alert variant="success" onClose={() => setFeedback(null)}>
                {feedback}
              </Alert>
            )}
            {formError && <Alert variant="danger">{formError}</Alert>}

            {childrenList.length > 0 && (
              <div>
                <label
                  htmlFor="support-student"
                  className="block text-xs font-medium text-[var(--color-text)] mb-1"
                >
                  Enfant concerné (facultatif)
                </label>
                <select
                  id="support-student"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full min-h-10 border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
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

            <Input
              label="Sujet / Matière"
              placeholder="Ex. Question sur une note ou une tranche..."
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              error={fieldErrors.subject}
              required
            />

            <div>
              <label
                htmlFor="support-description"
                className="block text-xs font-medium text-[var(--color-text)] mb-1"
              >
                Description
              </label>
              <textarea
                id="support-description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Décrivez votre demande..."
                required
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              />
              {fieldErrors.description && (
                <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.description}</p>
              )}
            </div>

            <Button type="submit" className="w-full" isLoading={createMutation.isPending}>
              Envoyer la demande
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mes demandes ({messages.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {messagesQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(messagesQuery.error)}</Alert>
          ) : messagesQuery.isLoading ? (
            <p className="text-xs text-[var(--color-text-muted)]" role="status">
              Chargement de vos demandes...
            </p>
          ) : messages.length === 0 ? (
            <EmptyState
              title="Aucune demande envoyée"
              description="Vos échanges avec l'administration apparaîtront ici."
            />
          ) : (
            <ul className="space-y-3">
              {messages.map((msg) => {
                const statusMeta = SUPPORT_STATUS_META[msg.status]
                return (
                  <li
                    key={msg.id}
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-1.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-text)]">{msg.subject}</span>
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                    </div>
                    {msg.student_name && (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Élève : {msg.student_name}
                      </p>
                    )}
                    <p className="text-xs text-[var(--color-text)]">{msg.description}</p>
                    {msg.school_reply && (
                      <div className="rounded bg-[var(--color-surface)] border border-[var(--color-border)] p-2 text-xs text-[var(--color-text)]">
                        <strong>Réponse de l’école :</strong> {msg.school_reply}
                      </div>
                    )}
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      Envoyé le {formatDateTimeFr(msg.created_at)}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
