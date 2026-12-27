import { getHumanErrorMessage } from '../../api/errors'
import { Alert } from '../../components/ui'
import { SheetSection } from '../parent/ParentSheet'
import { photoTitle, useParentConsentsQuery, useUpdateConsentsMutation } from './hooks'
import { PhotoChoiceList } from './PhotoChoice'

/** Dans le profil : le parent change d'avis quand il veut, enfant par enfant. */
export function PhotoConsentSection() {
  const { data, error } = useParentConsentsQuery()
  const update = useUpdateConsentsMutation()
  const failure = error ?? update.error
  return (
    <SheetSection title={photoTitle(data?.children.length ?? 1)}>
      {failure && <Alert variant="danger">{getHumanErrorMessage(failure)}</Alert>}
      {data && (
        <>
          <PhotoChoiceList
            childrenList={data.children}
            choices={(update.isPending && update.variables.photo_consents) || {}}
            disabled={update.isPending}
            onChange={(id, choice) => update.mutate({ photo_consents: { [id]: choice } })}
          />
          <p className="mt-2 text-sm text-[var(--color-text-muted)]">
            Si vous refusez, la photo déjà enregistrée de cet enfant est supprimée.
          </p>
          <p role="status" className="text-sm font-medium text-[var(--color-success)]">
            {update.isSuccess && 'Choix enregistré.'}
          </p>
        </>
      )}
    </SheetSection>
  )
}
