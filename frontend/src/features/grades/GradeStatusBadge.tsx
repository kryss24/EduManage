import type { EntryStatus } from '../../api/types/grades'
import { Badge } from '../../components/ui'

const STATUS_META: Record<
  EntryStatus,
  { label: string; variant: 'neutral' | 'warning' | 'success' }
> = {
  NOT_STARTED: { label: 'Non commencée', variant: 'neutral' },
  PARTIAL: { label: 'Partielle', variant: 'warning' },
  COMPLETE: { label: 'Complète', variant: 'success' },
}

export function GradeStatusBadge({ status }: { status: EntryStatus }) {
  const meta = STATUS_META[status]
  return <Badge variant={meta.variant}>{meta.label}</Badge>
}
