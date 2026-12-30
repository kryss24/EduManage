import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { Alert, Button } from '../../components/ui'
import type { SchoolSettingsDto } from '../../api/types/schoolSettings'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import { useSupportMutations } from '../support/hooks'
import { useParentChildrenQuery } from './hooks'
import { ParentSheet, SheetTitle } from './ParentSheet'
import { RecipientSelect } from './RecipientSelect'
import { SchoolLabel } from './SchoolLabel'
import { useParentSchools } from './schools'
import { ParentSupportList } from './ParentSupportList'
import { ParentSupportThread } from './ParentSupportThread'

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
          <a
            href={`tel:${settings.phone.replace(/ /g, '')}`}
            className="text-action py-2 text-[var(--color-action)]"
          >
            {settings.phone}
          </a>
        )}
        {settings.email && (
          <a
            href={`mailto:${settings.email}`}
            className="text-action py-2 text-[var(--color-action)]"
          >
            {settings.email}
          </a>
        )}
      </p>
    </address>
  )
}

export function ParentSupportPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestId = searchParams.get('request')

  const openRequest = (id: string | null) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (id) next.set('request', id)
      else next.delete('request')
      return next
    })

  if (requestId) {
    return <ParentSupportThread requestId={requestId} onBack={() => openRequest(null)} />
  }
  return <NewRequestSheet childId={searchParams.get('child')} openRequest={openRequest} />
}

function NewRequestSheet({
  childId,
  openRequest,
}: {
  childId: string | null
  openRequest: (id: string) => void
}) {
  const childrenList = useParentChildrenQuery().data?.results ?? []
  const { schools, hasSeveral } = useParentSchools()
  const { create: createMutation } = useSupportMutations('parent')

  const [chosen, setChosen] = useState<string | null>(null)
  // Avec plusieurs écoles, rien n'est envoyé sans savoir laquelle : l'enfant affiché, ou un choix
  const target =
    chosen ?? (hasSeveral && childrenList.some((c) => c.student_id === childId) ? childId! : '')
  const targetSchool = hasSeveral
    ? (schools.find((s) => s.id === target)?.id ??
      childrenList.find((c) => c.student_id === target)?.school)
    : schools[0]?.id
  const canMessage = schools.find((s) => s.id === targetSchool)?.can_message
  const settingsQuery = useSchoolSettingsQuery(targetSchool)
  const settings = targetSchool ? settingsQuery.data : undefined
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
        school: targetSchool,
        student: childrenList.some((c) => c.student_id === target) ? target : null,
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

  return (
    <ParentSheet margin>
      <SheetTitle note="Une question, une absence à signaler ? L’administration vous répond ici.">
        Écrire à l’école
      </SheetTitle>

      <RecipientSelect
        value={target}
        childrenList={childrenList}
        schools={schools}
        onChange={setChosen}
      />
      {hasSeveral && fieldErrors.school && (
        <p className="mt-1 text-sm text-[var(--color-danger)]">{fieldErrors.school}</p>
      )}
      {hasSeveral && targetSchool && (
        <p className="mt-3 text-sm">
          Votre message ira à{' '}
          <SchoolLabel
            schoolId={targetSchool}
            name={schools.find((s) => s.id === targetSchool)?.name ?? ''}
          />
        </p>
      )}
      <SchoolContact settings={settings} />

      {settings?.parents_can_write === false || canMessage === false ? (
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

          <Button
            type="submit"
            className="w-full"
            isLoading={createMutation.isPending}
            disabled={hasSeveral && !targetSchool}
          >
            Envoyer la demande
          </Button>
        </form>
      )}

      <ParentSupportList onOpen={openRequest} />
    </ParentSheet>
  )
}
