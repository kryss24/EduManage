import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { DocumentTemplateDto } from '../../api/types/documentTemplates'
import { ActionIcon, Alert, Button } from '../../components/ui'
import { REQUIRED_ZONES, zoneInfo } from '../../config/documentZones'
import { EditorBoard } from './EditorBoard'
import { ExampleModal } from './ExampleModal'
import {
  useDraftZones,
  useTemplateMutations,
  useTemplatesQuery,
  type SaveState,
} from './hooks'
import { missingZones } from './zones'

const BACK = '/settings?tab=templates'

export function TemplateEditorPage() {
  const { id } = useParams()
  const query = useTemplatesQuery()
  const template = query.data?.find((item) => item.id === id)
  if (template) return <TemplateEditor key={template.id} template={template} />
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Modèle de document</h1>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.data ? (
        <Alert variant="info">Ce modèle a été supprimé.</Alert>
      ) : (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement du modèle...
        </p>
      )}
      <Link to={BACK} className="text-action text-sm text-[var(--color-primary)]">
        Retour aux modèles
      </Link>
    </div>
  )
}

const SAVE_LABELS: Record<SaveState, string> = {
  saved: 'Brouillon enregistré',
  saving: 'Enregistrement...',
  failed: 'Brouillon non enregistré',
}

function TemplateEditor({ template }: { template: DocumentTemplateDto }) {
  const draft = useDraftZones(template)
  const { activate } = useTemplateMutations()
  const [isShowingExample, setIsShowingExample] = useState(false)
  const [message, setMessage] = useState<{ variant: 'success' | 'danger'; text: string } | null>(
    null,
  )
  const missing = missingZones(REQUIRED_ZONES[template.kind], draft.zones)
  const isUpToDate =
    template.is_used && !template.has_unused_changes && draft.state === 'saved'

  const handleUse = async () => {
    setMessage(null)
    if (!(await draft.flush())) {
      setMessage({ variant: 'danger', text: 'Le brouillon n’a pas pu être enregistré.' })
      return
    }
    activate.mutate(template.id, {
      onSuccess: () => setMessage({ variant: 'success', text: USED[template.kind] }),
      onError: (error) => setMessage({ variant: 'danger', text: getHumanErrorMessage(error) }),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-2xl font-bold">{template.name}</h1>
          <Link to={BACK} className="text-action text-sm text-[var(--color-primary)]">
            Retour aux modèles
          </Link>
          <p
            role="status"
            className={`text-sm ${draft.state === 'failed' ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-muted)]'}`}
          >
            {SAVE_LABELS[draft.state]}
          </p>
          {draft.state === 'failed' && (
            <button
              type="button"
              onClick={() => void draft.flush()}
              className="text-action cursor-pointer text-sm text-[var(--color-primary)]"
            >
              Réessayer
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setIsShowingExample(true)}>
            <ActionIcon name="view" />
            Voir un exemple
          </Button>
          <Button
            onClick={() => void handleUse()}
            isLoading={activate.isPending}
            disabled={missing.length > 0 || isUpToDate}
          >
            {isUpToDate
              ? 'Modèle utilisé'
              : template.is_used
                ? 'Appliquer les changements'
                : 'Utiliser ce modèle'}
          </Button>
        </div>
      </div>
      {message && (
        <Alert variant={message.variant} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}
      {template.kind === 'student_card' && missingZones(['qr_code'], draft.zones).length > 0 && (
        <Alert variant="info">
          Placez le QR pour que les enseignants puissent scanner les cartes. Sans QR, l’appel se
          fait à la main.
        </Alert>
      )}
      {missing.length > 0 && (
        <p className="text-sm text-[var(--color-text-muted)]">
          À placer avant de l’utiliser :{' '}
          <strong className="font-medium text-[var(--color-text)]">
            {missing.map((key) => zoneInfo(key).label).join(', ')}
          </strong>
        </p>
      )}
      <EditorBoard template={template} zones={draft.zones} onChange={draft.change} />
      {isShowingExample && (
        <ExampleModal
          template={template}
          zones={draft.zones}
          onClose={() => setIsShowingExample(false)}
        />
      )}
    </div>
  )
}

const USED = {
  report_card:
    'Les prochains bulletins publiés auront ce modèle. Ceux déjà publiés ne changent pas.',
  student_card: 'Les prochaines cartes imprimées auront ce modèle.',
  honor_roll: 'Les prochains tableaux d’honneur imprimés auront ce modèle.',
}
