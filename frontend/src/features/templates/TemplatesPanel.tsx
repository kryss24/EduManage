import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { DocumentKind, DocumentTemplateDto } from '../../api/types/documentTemplates'
import { Alert, Button, Modal } from '../../components/ui'
import { KIND_LABELS } from '../../config/documentZones'
import { ExampleModal } from './ExampleModal'
import { useTemplateMutations, useTemplatesQuery } from './hooks'
import { ImportTemplate } from './ImportTemplate'
import { StandardCard, TemplateCard } from './TemplateCard'

const KINDS: DocumentKind[] = ['report_card', 'student_card', 'honor_roll']

/** Bulletin et carte d'élève : ceux d'EduManage, ou ceux de l'école. */
export function TemplatesPanel() {
  const query = useTemplatesQuery()
  const { activate, activateStandard, remove } = useTemplateMutations()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [example, setExample] = useState<DocumentTemplateDto | null>(null)
  const [removing, setRemoving] = useState<DocumentTemplateDto | null>(null)
  const onError = (failure: unknown) => setError(getHumanErrorMessage(failure))

  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des modèles...
      </p>
    )
  }
  const templates = query.data

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-cursive text-xl leading-relaxed text-[var(--color-brand-navy)]">
          Modèles de documents
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Importez les documents de votre école, puis placez les informations dessus.
        </p>
      </div>
      {error && (
        <Alert variant="danger" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {KINDS.map((kind) => (
        <KindSection key={kind} title={KIND_LABELS[kind]}>
          <StandardCard
            kind={kind}
            isUsed={!templates.some((item) => item.kind === kind && item.is_used)}
            isPending={activateStandard.isPending}
            onUse={() => activateStandard.mutate(kind, { onError })}
          />
          {templates
            .filter((item) => item.kind === kind)
            .map((item) => (
              <TemplateCard
                key={item.id}
                template={item}
                isPending={activate.isPending && activate.variables === item.id}
                onUse={() => activate.mutate(item.id, { onError })}
                onExample={() => setExample(item)}
                onRemove={() => setRemoving(item)}
              />
            ))}
        </KindSection>
      ))}
      <ImportTemplate onImported={(item) => navigate(`/settings/templates/${item.id}`)} />
      {example && (
        <ExampleModal template={example} zones={example.zones} onClose={() => setExample(null)} />
      )}
      {removing && (
        <Modal isOpen onClose={() => setRemoving(null)} title={`Supprimer ${removing.name}`}>
          <p className="text-sm">
            {removing.is_used
              ? 'Ce modèle est utilisé : les prochains documents auront celui d’EduManage.'
              : 'Les zones placées sur ce modèle seront perdues.'}{' '}
            {removing.kind === 'report_card' && 'Les bulletins déjà publiés ne changent pas.'}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              isLoading={remove.isPending}
              onClick={() =>
                remove.mutate(removing.id, { onError, onSettled: () => setRemoving(null) })
              }
            >
              Supprimer le modèle
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function KindSection({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-4 border-b border-[var(--color-border)] pb-2 text-lg font-semibold">
        {title}
      </h3>
      <div className="grid gap-4 xl:grid-cols-2">{children}</div>
    </section>
  )
}
