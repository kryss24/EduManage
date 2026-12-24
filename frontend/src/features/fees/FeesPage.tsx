import { useMemo, useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { FeeClassroomOverviewDto } from '../../api/types/fees'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, EmptyState, ExcelImportModal, runBatchImport } from '../../components/ui'
import { FEES_IMPORT_TEMPLATE, parseFeeConfigExcelRow } from './excelTemplate'
import { useFeeMutations, useFeesOverviewQuery } from './hooks'
import { useFeeEditor } from './useFeeEditor'
import { useFeeCopy } from './useFeeCopy'
import { FeesHeader } from './FeesHeader'
import { FeeClassroomList } from './FeeClassroomList'
import { FeeEditorCard } from './FeeEditorCard'
import { FeeScheduleCard } from './FeeScheduleCard'
import { CopyFeesModal } from './CopyFeesModal'

export function FeesPage() {
  const { permissions } = useAuth()
  const canWrite = hasFeatureAccess(permissions, 'tuition_payments', 'A')

  const [selectedYearId, setSelectedYearId] = useState<string>('')
  const overviewQuery = useFeesOverviewQuery(selectedYearId || undefined)

  const overview = overviewQuery.data
  const availableYears = useMemo(() => overview?.available_years ?? [], [overview?.available_years])
  const classrooms = useMemo(() => overview?.classrooms ?? [], [overview?.classrooms])
  const currentYear = availableYears.find((y) => y.id === overview?.academic_year)
  const isArchived = Boolean(currentYear?.is_archived)
  const editable = canWrite && !isArchived

  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('')
  const selectedClassroom: FeeClassroomOverviewDto | undefined =
    classrooms.find((c) => c.classroom === selectedClassroomId) ?? classrooms[0]
  const [feedback, setFeedback] = useState<string | null>(null)

  const [importOpen, setImportOpen] = useState(false)

  const { upsertConfig, createConfig, copyConfigs } = useFeeMutations()
  const editor = useFeeEditor({
    selectedClassroom,
    currentYear,
    editable,
    setFeedback,
    upsertConfig,
  })
  const copy = useFeeCopy({ classrooms, selectedClassroom, copyConfigs, setFeedback })

  return (
    <div className="space-y-6">
      <FeesHeader
        availableYears={availableYears}
        selectedYearId={selectedYearId}
        overview={overview}
        setSelectedYearId={setSelectedYearId}
        setSelectedClassroomId={setSelectedClassroomId}
        editor={editor}
        editable={editable}
        setImportOpen={setImportOpen}
      />

      {!canWrite && (
        <Alert variant="info">
          Mode consultation uniquement : seul un administrateur peut modifier ou copier les
          configurations de pension.
        </Alert>
      )}

      {isArchived && (
        <Alert variant="warning">
          Cette année scolaire est archivée : les configurations de pension sont en lecture seule.
        </Alert>
      )}

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      {overviewQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(overviewQuery.error)}</Alert>
      ) : overviewQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des configurations de pension...
        </p>
      ) : classrooms.length === 0 ? (
        <EmptyState
          title="Aucune classe trouvée"
          description="Créez d'abord les classes de l'année scolaire avant de configurer leurs pensions."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Liste des classes */}
          <FeeClassroomList
            classrooms={classrooms}
            selectedClassroom={selectedClassroom}
            setSelectedClassroomId={setSelectedClassroomId}
            editor={editor}
          />

          {/* Éditeur & Aperçu */}
          {selectedClassroom && (
            <div className="lg:col-span-8 space-y-4">
              <FeeEditorCard
                selectedClassroom={selectedClassroom}
                currentYear={currentYear}
                editable={editable}
                copy={copy}
                editor={editor}
                upsertConfig={upsertConfig}
              />

              <FeeScheduleCard editor={editor} />
            </div>
          )}
        </div>
      )}

      {/* Modale copie vers d'autres classes */}
      <CopyFeesModal
        copy={copy}
        selectedClassroom={selectedClassroom}
        editor={editor}
        copyConfigs={copyConfigs}
      />

      {/* Modale d'import Excel en masse */}
      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des configurations de pension (Excel / CSV)"
        description="Téléchargez le modèle, renseignez les montants entiers en FCFA et jusqu'à 4 tranches par classe."
        template={FEES_IMPORT_TEMPLATE}
        parseRow={(values, rowNumber) => parseFeeConfigExcelRow(values, rowNumber, classrooms)}
        importRows={(rows) => runBatchImport(rows, (payload) => createConfig.mutateAsync(payload))}
        onCompleted={(count) => {
          if (count > 0) {
            setFeedback(
              `${count} configuration${count > 1 ? 's' : ''} de pension importée${count > 1 ? 's' : ''}.`,
            )
          }
        }}
      />
    </div>
  )
}
