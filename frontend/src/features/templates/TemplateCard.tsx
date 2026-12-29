import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { DocumentKind, DocumentTemplateDto } from '../../api/types/documentTemplates'
import { Badge, Button } from '../../components/ui'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { formatDateFr } from '../../utils/formatters'
import { DocumentSheet } from './DocumentSheet'
import { BASE_PAPER } from './zones'

const LINK = 'text-action cursor-pointer text-sm'

function Frame({ kind, sheet, children }: { kind: DocumentKind; sheet: ReactNode; children: ReactNode }) {
  return (
    <article className="flex flex-wrap items-start gap-4 rounded-xl border border-[var(--color-border)] bg-white p-4">
      <div className={`shrink-0 ${kind === 'report_card' ? 'w-24' : 'w-36'}`}>{sheet}</div>
      <div className="min-w-0 flex-1 basis-44">{children}</div>
    </article>
  )
}

export function StandardCard({
  kind,
  isUsed,
  isPending,
  onUse,
}: {
  kind: DocumentKind
  isUsed: boolean
  isPending: boolean
  onUse: () => void
}) {
  const { width, height } = BASE_PAPER[kind]
  return (
    <Frame
      kind={kind}
      sheet={
        <DocumentSheet paper={{ width, height }} className="rounded border border-[var(--color-border)]">
          {SKETCHES[kind]}
        </DocumentSheet>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Modèle EduManage</h4>
        {isUsed && <Badge variant="success">Utilisé</Badge>}
      </div>
      <p className="mt-1 mb-3 text-sm text-[var(--color-text-muted)]">Toujours disponible</p>
      {!isUsed && (
        <Button size="sm" variant="secondary" isLoading={isPending} onClick={onUse}>
          Utiliser
        </Button>
      )}
    </Frame>
  )
}

interface TemplateCardProps {
  template: DocumentTemplateDto
  isPending: boolean
  onUse: () => void
  onExample: () => void
  onRemove: () => void
}

export function TemplateCard(props: TemplateCardProps) {
  const { template, isPending, onUse, onExample, onRemove } = props
  const background = useProtectedImage(template.pages[0]?.url)
  const missing = template.missing_zones.length
  const editor = `/settings/templates/${template.id}`
  return (
    <Frame
      kind={template.kind}
      sheet={
        <DocumentSheet
          paper={template}
          background={background}
          className="rounded border border-[var(--color-border)]"
        >
          {null}
        </DocumentSheet>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="min-w-0 font-semibold break-words">{template.name}</h4>
        {template.is_used ? (
          <Badge variant="success">Utilisé</Badge>
        ) : (
          <Badge variant="warning">Brouillon</Badge>
        )}
      </div>
      <p className="mt-1 mb-3 text-sm text-[var(--color-text-muted)]">
        {missing > 0
          ? `${missing} ${missing > 1 ? 'zones' : 'zone'} à placer`
          : template.has_unused_changes
            ? 'Des changements ne sont pas encore appliqués'
            : `Importé le ${formatDateFr(template.created_at)}`}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {missing > 0 ? (
          <Link
            to={editor}
            className="inline-flex min-h-9 items-center rounded-lg bg-[var(--color-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
          >
            Continuer
          </Link>
        ) : (
          <>
            {(!template.is_used || template.has_unused_changes) && (
              <Button size="sm" isLoading={isPending} onClick={onUse}>
                {template.is_used ? 'Appliquer' : 'Utiliser'}
              </Button>
            )}
            <Link to={editor} className={`${LINK} text-[var(--color-primary)]`}>
              Modifier les zones
            </Link>
            <button
              type="button"
              onClick={onExample}
              className={`${LINK} text-[var(--color-primary)]`}
            >
              Voir un exemple
            </button>
          </>
        )}
        <button
          type="button"
          aria-label={`Supprimer ${template.name}`}
          onClick={onRemove}
          className={`${LINK} text-[var(--color-red-ink)]`}
        >
          Supprimer
        </button>
      </div>
    </Frame>
  )
}

function ReportSketch() {
  return (
    <svg viewBox="0 0 210 297" className="absolute inset-0" aria-hidden="true">
      <path d="M15 24h70" stroke="#032b61" strokeWidth="8" />
      <path d="M130 24h65M15 40h50" stroke="#c4cfde" strokeWidth="5" />
      <path d="M15 52h180" stroke="#032b61" strokeWidth="2" />
      <path d="M15 66h180v22H15zM15 104h180v106H15zM15 125h180" fill="none" stroke="#a9b8cf" strokeWidth="2" />
      <path d="M25 142h70M25 160h58M25 178h76M25 196h50M150 142h20M150 160h20M150 178h20M150 196h20" stroke="#c4cfde" strokeWidth="5" />
      <path d="M15 226h45" stroke="#c2412d" strokeWidth="8" />
      <path d="M140 250h55" stroke="#c4cfde" strokeWidth="5" />
    </svg>
  )
}

function CardSketch() {
  return (
    <svg viewBox="0 0 856 540" className="absolute inset-0" aria-hidden="true">
      <circle cx="85" cy="75" r="45" fill="#0b4a9a" />
      <path d="M155 75h330" stroke="#032b61" strokeWidth="28" />
      <path d="M40 135h776" stroke="#032b61" strokeWidth="5" />
      <path d="M40 170h240v310H40z" fill="#eef3fa" stroke="#a9b8cf" strokeWidth="5" />
      <path d="M320 205h360" stroke="#032b61" strokeWidth="28" />
      <path d="M320 285h240M320 355h280M320 425h210" stroke="#c4cfde" strokeWidth="22" />
    </svg>
  )
}

function HonorRollSketch() {
  return (
    <svg viewBox="0 0 297 210" className="absolute inset-0" aria-hidden="true">
      <path d="M9 9h279v192H9z" fill="none" stroke="#032b61" strokeWidth="2" />
      <path d="M85 30h127M110 85h77" stroke="#c4cfde" strokeWidth="6" />
      <path d="M95 62h107" stroke="#032b61" strokeWidth="11" />
      <path d="M60 95h36v46H60z" fill="#eef3fa" stroke="#a9b8cf" strokeWidth="2" />
      <path d="M108 106h110" stroke="#032b61" strokeWidth="9" />
      <path d="M108 122h60M108 135h90M25 178h50M215 178h50" stroke="#c4cfde" strokeWidth="6" />
    </svg>
  )
}

const SKETCHES: Record<DocumentKind, ReactNode> = {
  report_card: <ReportSketch />,
  student_card: <CardSketch />,
  honor_roll: <HonorRollSketch />,
}
