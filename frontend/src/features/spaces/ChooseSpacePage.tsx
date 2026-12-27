import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SpaceRequestDto } from '../../api/types/spaces'
import { PaperPage } from '../../components/PaperPage'
import { Alert, Button } from '../../components/ui'
import { RequestSlip } from '../teacherSchools/RequestSlip'
import { isStaffRole, POST_LABELS } from './posts'
import {
  useAnswerRequestMutation,
  useLastSpace,
  useOpenSpaceMutation,
  useSpacesQuery,
} from './hooks'
import { ParentBook, PostRegister } from './SpaceBooks'

/** Après la connexion : l'espace parent ou l'un des postes de travail, avec le même compte. */
export function ChooseSpacePage() {
  const { data, error, isPending, refetch } = useSpacesQuery()
  const last = useLastSpace()
  const open = useOpenSpaceMutation()

  return (
    <PaperPage
      title="Que voulez-vous ouvrir ?"
      subtitle="Vous pourrez changer depuis le menu, sans vous reconnecter."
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
        <div
          className={`grid items-start gap-8 ${data.parent ? 'md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]' : ''}`}
        >
          {data.parent && (
            <ParentBook
              space={data.parent}
              isLast={last?.space === 'PARENT'}
              isBusy={open.isPending}
              onOpen={() => open.mutate({ space: 'PARENT', school: null })}
            />
          )}
          {data.posts.length > 0 && (
            <section aria-labelledby="your-work">
              <h2 id="your-work" className="mb-3 text-lg font-semibold">
                Votre travail
              </h2>
              <ul className="space-y-4">
                {data.posts.map((post) => (
                  <li key={`${post.role}:${post.school.id}`}>
                    <PostRegister
                      post={post}
                      isLast={last?.space === post.role && last.school?.id === post.school.id}
                      isBusy={open.isPending}
                      onOpen={() => open.mutate({ space: post.role, school: post.school })}
                    />
                  </li>
                ))}
              </ul>
            </section>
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
          post={isStaffRole(request.role) ? POST_LABELS[request.role] : undefined}
          studentNames={request.role === 'PARENT' ? request.student_names : undefined}
          isPending={answer.isPending}
          onAnswer={(accept) => send(request, accept)}
        />
      ))}
    </div>
  )
}
