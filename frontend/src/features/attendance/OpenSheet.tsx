import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { MarkStatus, RollCallSheetDto } from '../../api/types/attendance'
import { Alert, Button, EmptyState } from '../../components/ui'
import type { OfflineWeek } from '../offline/week'
import { rollCallPath } from './format'
import { ManualList } from './ManualList'
import { ReviewSheet } from './ReviewSheet'
import { countText, hasScans, lateAt, nameOf, outcomes, toInput } from './rollDraft'
import { SheetFrame } from './SheetFrame'
import { ScanCards } from './ScanCards'
import { useFinishRollCall, useRollDraft } from './useRollCall'

interface Props {
  sheet: RollCallSheetDto
  kept: OfflineWeek | null | undefined
  back: { to: string; label: string }
}

const without = <T,>(items: Record<string, T>, id: string) =>
  Object.fromEntries(Object.entries(items).filter(([key]) => key !== id))

function absentText(names: string[]): string {
  if (names.length === 0) return 'Aucun élève ne sera noté absent.'
  if (names.length === 1) return `${names[0]} sera noté absent.`
  return `${names.slice(0, -1).join(', ')} et ${names.at(-1)} seront notés absents.`
}

/** Appel pas encore fait : à la main, ou en scannant les cartes puis en vérifiant. */
export function OpenSheet({ sheet, kept, back }: Props) {
  const { slot, pupils, late_after_minutes: lateAfter } = sheet
  const target = { classroom: slot.classroom.id, date: slot.date, start_time: slot.start_time }
  const path = rollCallPath(target)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { draft, change, forget } = useRollDraft(target)
  const finish = useFinishRollCall(kept)
  if (!draft) return null

  const now = () => new Date(Date.now() + (kept?.offset ?? 0)).toISOString()
  const edits = {
    onChoose: (id: string, status: MarkStatus) =>
      change((current) => {
        if (current.marks[id]?.status === status) {
          return { ...current, marks: without(current.marks, id) }
        }
        const minutes = String(lateAt(now(), slot.start_time, lateAfter) || lateAfter)
        const mark = { status, minutes: hasScans(current) ? minutes : String(lateAfter) }
        return { ...current, marks: { ...current.marks, [id]: mark } }
      }),
    onMinutes: (id: string, minutes: string) =>
      change((current) => ({
        ...current,
        marks: { ...current.marks, [id]: { status: 'LATE', minutes } },
      })),
  }
  const scan = (id: string, code: string) =>
    change((current) => ({
      marks: without(current.marks, id),
      scans: { ...current.scans, [id]: { code, at: now() } },
    }))
  const removeScan = (id: string) =>
    change((current) => ({ ...current, scans: without(current.scans, id) }))

  if (params.get('step') === 'scan') {
    return (
      <ScanCards
        slot={slot}
        pupils={pupils}
        lateAfter={lateAfter}
        draft={draft}
        onScan={scan}
        onCancel={removeScan}
        back={path}
        onContinue={() => navigate(path)}
      />
    )
  }

  const rows = outcomes(draft, pupils, slot.start_time, lateAfter)
  const isReady = rows.every((row) => !row.isIncomplete)
  const isReview = hasScans(draft)
  const text = countText(rows, lateAfter)
  const submit = () =>
    finish.mutate(
      {
        body: toInput(target, draft, rows),
        text: `Appel de ${slot.classroom.name}, ${slot.label}, ${slot.start_time}\u00a0: ${text}`,
      },
      { onSuccess: () => void forget().then(() => navigate(back.to)) },
    )
  return (
    <SheetFrame
      slot={slot}
      isNotebook={isReview}
      back={isReview ? { to: `${path}&step=scan`, label: 'Scanner les cartes' } : back}
    >
      {pupils.length === 0 ? (
        <EmptyState title="Cette classe n’a aucun élève" />
      ) : (
        <>
          {isReview ? (
            <ReviewSheet
              rows={rows}
              marks={draft.marks}
              lateAfter={lateAfter}
              onRemoveScan={removeScan}
              {...edits}
            />
          ) : (
            <>
              {pupils.some((pupil) => pupil.card_code) && (
                <Link
                  to={`${path}&step=scan`}
                  className="mt-4 flex min-h-12 items-center justify-center rounded-lg border border-[var(--color-primary)] bg-white px-4 font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary-light)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                >
                  Scanner les cartes
                </Link>
              )}
              <ManualList pupils={pupils} marks={draft.marks} lateAfter={lateAfter} {...edits} />
            </>
          )}
          <FinishBar
            text={isReady ? text : 'Indiquez les minutes de retard.'}
            detail={
              isReview
                ? absentText(rows.filter((r) => r.status === 'ABSENT').map((r) => nameOf(r.pupil)))
                : undefined
            }
            error={finish.error}
            disabled={!isReady}
            isSending={finish.isPending}
            label={isReview ? 'Confirmer et terminer l’appel' : 'Terminer l’appel'}
            onFinish={submit}
          />
        </>
      )}
    </SheetFrame>
  )
}

interface FinishBarProps {
  text: string
  detail?: string
  error: Error | null
  disabled: boolean
  isSending: boolean
  label: string
  onFinish: () => void
}

function FinishBar({ text, detail, error, disabled, isSending, label, onFinish }: FinishBarProps) {
  return (
    <div className="sticky -bottom-3 z-10 mt-4 space-y-2 rounded-t-xl border border-b-0 border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-lg sm:-bottom-6 sm:pb-6">
      {error && <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>}
      <div aria-live="polite" className={`text-sm ${detail ? '' : 'text-center'}`}>
        <p className={detail ? 'font-bold' : 'font-medium'}>{text}</p>
        {detail && (
          <p className="max-h-20 overflow-y-auto text-[var(--color-text-muted)]">{detail}</p>
        )}
      </div>
      <Button
        className="h-12 w-full text-base"
        disabled={disabled}
        isLoading={isSending}
        onClick={onFinish}
      >
        {label}
      </Button>
    </div>
  )
}
