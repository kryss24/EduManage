import { useQueryClient } from '@tanstack/react-query'
import type { ClassroomDto } from '../../api/generated/schema'
import { updateTeacher } from '../../api/resources/teachers'
import type { TeacherDto } from '../../api/types/teachersSubjects'
import { useAuth } from '../../auth'
import { ExcelImportModal, runBatchImport } from '../../components/ui'
import { ImportInvitation } from '../invitations/ImportInvitation'
import { buildTeachersExcelTemplate, parseTeacherImportRow } from './excelTemplate'
import { useTeacherMutations } from './hooks'

interface TeachersImportProps {
  isOpen: boolean
  onClose: () => void
  classrooms: ClassroomDto[]
  canSetSalary: boolean
  onCompleted: (message: string) => void
}

export function TeachersImport({
  isOpen,
  onClose,
  classrooms,
  canSetSalary,
  onCompleted,
}: TeachersImportProps) {
  const { createTeacher } = useTeacherMutations()
  const { effectiveSchoolId } = useAuth()
  const queryClient = useQueryClient()

  const renderFollowUp = (teachers: TeacherDto[]) => {
    const invitees = teachers
      .filter((t) => t.is_active && !t.user)
      .map((t) => ({ id: t.id, name: `${t.first_name} ${t.last_name}` }))
    if (invitees.length === 0) return null
    return (
      <ImportInvitation
        noun="enseignant"
        invitees={invitees}
        invite={(id) => updateTeacher(id, { create_account: true })}
        onInvited={() =>
          void queryClient.invalidateQueries({ queryKey: ['school', effectiveSchoolId] })
        }
        onClose={onClose}
      />
    )
  }

  return (
    <ExcelImportModal
      isOpen={isOpen}
      onClose={onClose}
      title="Importer des enseignants (Excel)"
      description="Importez votre équipe pédagogique FR/EN et ses affectations de classes via le modèle Excel."
      template={buildTeachersExcelTemplate(classrooms, canSetSalary)}
      parseRow={(values, rowNumber) =>
        parseTeacherImportRow(values, rowNumber, classrooms, canSetSalary)
      }
      importRows={(rows) => runBatchImport(rows, (payload) => createTeacher.mutateAsync(payload))}
      onCompleted={(count) =>
        onCompleted(`${count} enseignant${count > 1 ? 's importés' : ' importé'} avec succès.`)
      }
      renderFollowUp={renderFollowUp}
    />
  )
}
