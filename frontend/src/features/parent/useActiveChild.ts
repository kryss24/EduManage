import { useSearchParams } from 'react-router-dom'
import { useParentChildrenQuery } from './hooks'

/** Enfant affiché, porté par `?child=` pour rester le même d'un onglet à l'autre. */
export function useActiveChild() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = useParentChildrenQuery()
  const childrenList = query.data?.results ?? []
  const requested = searchParams.get('child')
  const activeChild =
    childrenList.find((c) => c.student_id === requested) ?? childrenList[0] ?? null

  const selectChild = (studentId: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('child', studentId)
      next.delete('reason')
      return next
    })
  }

  return { query, childrenList, activeChild, selectChild }
}
