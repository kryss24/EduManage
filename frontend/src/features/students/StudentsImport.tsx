import { useQueryClient } from '@tanstack/react-query'
import type { ClassroomDto } from '../../api/generated/schema'
import { updateGuardian } from '../../api/resources/students'
import type { StudentDetailDto, StudentGuardianDto } from '../../api/types/students'
import { useAuth } from '../../auth'
import { ExcelImportModal, runBatchImport } from '../../components/ui'
import { ImportInvitation } from '../invitations/ImportInvitation'
import { useParentAccountsAllowed } from '../settings/schoolSettingsHooks'
import { buildStudentsExcelTemplate, parseStudentImportRow } from './excelTemplate'
import { useStudentMutations } from './hooks'

interface StudentsImportProps {
  isOpen: boolean
  onClose: () => void
  classrooms: ClassroomDto[]
  onCompleted: (message: string) => void
}

/** Parents sans compte des élèves importés, une seule fois chacun même avec plusieurs enfants. */
function parentsWithoutAccount(students: StudentDetailDto[]): StudentGuardianDto[] {
  const byId = new Map(students.flatMap((s) => s.guardians).map((g) => [g.guardian_id, g]))
  return [...byId.values()].filter((g) => !g.has_account)
}

export function StudentsImport({ isOpen, onClose, classrooms, onCompleted }: StudentsImportProps) {
  const { createStudent } = useStudentMutations()
  const { effectiveSchoolId } = useAuth()
  const queryClient = useQueryClient()
  const canInvite = useParentAccountsAllowed()

  const renderFollowUp = (students: StudentDetailDto[]) => {
    const parents = parentsWithoutAccount(students)
    const invitees = parents
      .filter((g) => g.email)
      .map((g) => ({ id: g.guardian_id, name: `${g.first_name} ${g.last_name}`.trim() }))
    if (!canInvite || invitees.length === 0) return null
    return (
      <ImportInvitation
        noun="parent"
        invitees={invitees}
        withoutEmail={parents.length - invitees.length}
        invite={async (id) => {
          const { warnings = [] } = await updateGuardian(id, { create_account: true })
          if (warnings.length > 0) throw new Error(warnings.join(' '))
        }}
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
      title="Importer des élèves (Excel)"
      description="Inscrivez plusieurs élèves et leurs responsables légaux à partir du modèle Excel."
      template={buildStudentsExcelTemplate(classrooms)}
      parseRow={(values, rowNumber) => parseStudentImportRow(values, rowNumber, classrooms)}
      importRows={(rows) => runBatchImport(rows, (payload) => createStudent.mutateAsync(payload))}
      onCompleted={(count) =>
        onCompleted(`${count} élève${count > 1 ? 's inscrits' : ' inscrit'} avec succès.`)
      }
      renderFollowUp={renderFollowUp}
    />
  )
}
