import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { TeacherSchoolRequestDto } from '../../api/types/teacherSchools'
import { Alert } from '../../components/ui'
import { useAnswerTeacherSchoolMutation, useTeacherSchoolsQuery } from './hooks'
import { RequestSlip } from './RequestSlip'

/** Écoles qui ont inscrit l'enseignant : aucune ne s'ouvre sans son accord. */
export function TeacherSchoolRequests() {
  const { data } = useTeacherSchoolsQuery()
  const answer = useAnswerTeacherSchoolMutation()
  const [done, setDone] = useState<string | null>(null)
  const requests = data?.requests ?? []

  const send = ({ id, school_name }: TeacherSchoolRequestDto, accept: boolean) =>
    answer.mutate(
      { id, accept },
      {
        onSuccess: () =>
          setDone(
            accept
              ? `Vous avez rejoint ${school_name}. Son registre est maintenant disponible.`
              : `La demande de ${school_name} est refusée.`,
          ),
      },
    )

  if (requests.length === 0 && !done && !answer.isError) return null

  return (
    <div className="mb-10 max-w-3xl space-y-3">
      {done && (
        <Alert variant="success" onClose={() => setDone(null)}>
          {done}
        </Alert>
      )}
      {answer.isError && <Alert variant="danger">{getHumanErrorMessage(answer.error)}</Alert>}
      {requests.map((request) => (
        <RequestSlip
          key={request.id}
          title="Une nouvelle école vous attend"
          schoolName={request.school_name}
          isPending={answer.isPending}
          onAnswer={(accept) => send(request, accept)}
        />
      ))}
    </div>
  )
}
