import type { GradeRecordDto } from '../../api/types/grades'
import { StatusText } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { ClassroomLabel } from '../academics/ClassroomLabel'

interface GradeRecordsTableProps {
  records: GradeRecordDto[]
  getClassroomColor: (classroomId: string) => string
}

export function GradeRecordsTable({ records, getClassroomColor }: GradeRecordsTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th scope="col" className="py-2 pr-3">
              Élève
            </th>
            <th scope="col" className="py-2 pr-3">
              Classe
            </th>
            <th scope="col" className="py-2 pr-3">
              Matière
            </th>
            <th scope="col" className="py-2 pr-3">
              Séquence
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Note
            </th>
            <th scope="col" className="py-2 text-right">
              Mention (à valider)
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {records.map((rec) => (
            <tr key={rec.id}>
              <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                {rec.student_name}{' '}
                <span className="text-xs font-normal text-[var(--color-text-muted)]">
                  ({rec.student_matricule})
                </span>
              </th>
              <td className="py-2 pr-3">
                <ClassroomLabel
                  name={rec.classroom_name}
                  color={getClassroomColor(rec.classroom)}
                />
              </td>
              <td className="py-2 pr-3 text-[var(--color-text)]">
                {rec.subject_name}{' '}
                <span className="text-xs text-[var(--color-text-muted)]">
                  (coef. {rec.coefficient})
                </span>
              </td>
              <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                Séq. {rec.sequence_number}
              </td>
              <td className="py-2 pr-3 text-right font-semibold text-[var(--color-text)]">
                {formatGradeNumber(rec.value)} / 20
              </td>
              <td className="py-2 text-right">
                <StatusText tone={rec.pass_status === 'PASS' ? 'success' : 'danger'}>
                  {rec.pass_status === 'PASS' ? 'Réussi' : 'Échoué'}
                </StatusText>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
