import type { Dispatch, SetStateAction } from 'react'
import type { FeeClassroomOverviewDto } from '../../api/types/fees'
import { Card, CardHeader, CardTitle, CardContent, StatusText } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import type { FeeEditor } from './useFeeEditor'

interface FeeClassroomListProps {
  classrooms: FeeClassroomOverviewDto[]
  selectedClassroom: FeeClassroomOverviewDto | undefined
  setSelectedClassroomId: Dispatch<SetStateAction<string>>
  editor: FeeEditor
}

export function FeeClassroomList({
  classrooms,
  selectedClassroom,
  setSelectedClassroomId,
  editor,
}: FeeClassroomListProps) {
  return (
    <Card className="lg:col-span-4">
      <CardHeader>
        <CardTitle>Classes ({classrooms.length})</CardTitle>
      </CardHeader>
      <CardContent className="p-2">
        <ul className="divide-y divide-[var(--color-border)]" role="list">
          {classrooms.map((cls) => {
            const isSelected = selectedClassroom?.classroom === cls.classroom
            return (
              <li key={cls.classroom}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClassroomId(cls.classroom)
                    editor.setFormError(null)
                  }}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full text-left px-3 py-3 rounded-lg transition-colors flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[var(--color-primary-light)] border border-[var(--color-primary)]'
                      : 'hover:bg-[var(--color-bg)]'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-sm text-[var(--color-text)]">
                      {cls.classroom_name}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {cls.students_count} élève{cls.students_count > 1 ? 's' : ''}
                      {cls.config
                        ? ` · ${cls.config.installments.length} tranche${cls.config.installments.length > 1 ? 's' : ''}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusText tone={cls.is_configured ? 'success' : 'warning'}>
                      {cls.is_configured ? 'Configurée' : 'À configurer'}
                    </StatusText>
                    {cls.config && (
                      <p className="text-xs font-semibold text-[var(--color-text)] mt-1">
                        {formatMoney(cls.config.total_amount)}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
