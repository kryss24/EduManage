import { useClassroomsQuery } from './hooks'
import { useNotebookColor } from './useNotebookColor'

/** Renvoie la couleur de cahier d'une classe à partir de son identifiant. */
export function useClassroomColor(): (classroomId: string) => string {
  const getNotebookColor = useNotebookColor()
  const classrooms =
    useClassroomsQuery({ page_size: 100, ordering: 'level__order' }).data?.results ?? []
  return (classroomId) => getNotebookColor(classrooms.find((c) => c.id === classroomId)?.level)
}
