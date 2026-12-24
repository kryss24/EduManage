import type { EntryStatus } from '../../api/types/grades'
import { StatusText } from '../../components/ui'

const STATUS_META: Record<
  EntryStatus,
  { label: string; tone: 'neutral' | 'warning' | 'success' }
> = {
  NOT_STARTED: { label: 'Non commencée', tone: 'neutral' },
  PARTIAL: { label: 'Partielle', tone: 'warning' },
  COMPLETE: { label: 'Complète', tone: 'success' },
}

export function GradeStatusBadge({ status }: { status: EntryStatus }) {
  const meta = STATUS_META[status]
  return <StatusText tone={meta.tone}>{meta.label}</StatusText>
}
