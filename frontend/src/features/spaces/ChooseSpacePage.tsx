import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SpaceRequestDto } from '../../api/types/spaces'
import { PaperPage } from '../../components/PaperPage'
import { Alert, Button } from '../../components/ui'
import { RequestSlip } from '../teacherSchools/RequestSlip'
import {
  useAnswerRequestMutation,
  useLastSpace,
  useOpenSpaceMutation,
  useSpacesQuery,
} from './hooks'
import { ParentBook, TeacherBook } from './SpaceBooks'

/** Après la connexion : espace parent ou espace enseignant, avec le même compte. */
export function ChooseSpacePage() {
  const { data, error, isPending, refetch } = useSpacesQuery()
  const lastSpace = useLastSpace()
  const open = useOpenSpaceMutation()

  return (
    <PaperPage
      title="Que voulez-vous ouvrir ?"
      subtitle="Vous pourrez passer d’un espace à l’autre depuis le menu, sans vous reconnecter."
    >
      {error && (
        <Alert variant="danger" title="Vos espaces n’ont pas pu être chargés">
          <p>{getHumanErrorMessage(error)}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </Alert>
      )}
      {open.isError && (
        <Alert variant="danger" className="mb-6" title="Cet espace n’a pas pu s’ouvrir">
          {getHumanErrorMessage(open.error)}
        </Alert>
      )}
      {isPending && <p role="status">Chargement de vos espaces...</p>}
      {data && (
        <div className="grid items-end gap-8 pt-2 md:grid-cols-2">
          {data.parent && (
            <ParentBook
              space={data.parent}
              isLast={lastSpace === 'PARENT'}
              isBusy={open.isPending}
              onOpen={() => open.mutate('PARENT')}
            />
          )}
          {data.teacher && (
            <TeacherBook
              space={data.teacher}
              isLast={lastSpace === 'TEACHER'}
              isBusy={open.isPending}
              onOpen={() => open.mutate('TEACHER')}
            />
          )}
        </div>
      )}
      <SpaceRequests requests={data?.requests ?? []} />
    </PaperPage>
  )
}

function SpaceRequests({ requests }: { requests: SpaceRequestDto[] }) {
  const answer = useAnswerRequestMutation()
  const [done, setDone] = useState<string | null>(null)

  const send = (request: SpaceRequestDto, accept: boolean) =>
    answer.mutate(
      { request, accept },
      {
        onSuccess: () =>
          setDone(
            accept
              ? `${request.school_name} est maintenant reliée à votre compte.`
              : `La demande de ${request.school_name} est refusée.`,
          ),
      },
    )

  return (
    <div className="mt-10 space-y-3">
      {done && (
        <Alert variant="success" onClose={() => setDone(null)}>
          {done}
        </Alert>
      )}
      {answer.isError && <Alert variant="danger">{getHumanErrorMessage(answer.error)}</Alert>}
      {requests.map((request) => (
        <RequestSlip
          key={request.id}
          title="Une école vous attend"
          schoolName={request.school_name}
          studentNames={request.role === 'PARENT' ? request.student_names : undefined}
          isPending={answer.isPending}
          onAnswer={(accept) => send(request, accept)}
        />
      ))}
    </div>
  )
}
