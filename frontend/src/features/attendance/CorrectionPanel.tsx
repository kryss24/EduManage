import { useState } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { correctRollCall } from '../../api/resources/attendance'
import type {
  PupilMarkDto,
  RollCallCorrectionDto,
  RollCallSheetDto,
  RollCallSlotDto,
} from '../../api/types/attendance'
import { Alert, Button } from '../../components/ui'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { SidePanel } from '../timetable/SidePanel'
import { clock, doubtText, markText, plural, readMinutes } from './format'
import { useAttendanceMutation, useRollCallSheetQuery } from './hooks'
import { MarkButtons, MinutesField, type MarkDraft } from './MarkFields'
import { ReasonField } from './ReasonFields'

interface Props {
  slot: RollCallSlotDto
  onSaved: () => void
  onClose: () => void
}

export function CorrectionPanel({ slot, onSaved, onClose }: Props) {
  const query = useRollCallSheetQuery(slotTarget(slot))
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement de l’appel...
      </p>
    )
  }
  return (
    <div className="space-y-5">
      <CorrectionForm sheet={query.data} onSaved={onSaved} onClose={onClose} />
      {query.data.corrections.length > 0 && <History corrections={query.data.corrections} />}
    </div>
  )
}

const slotTarget = ({ classroom, date, start_time }: RollCallSlotDto) => ({
  classroom: classroom.id,
  date,
  start_time,
})

interface FormProps {
  sheet: RollCallSheetDto
  onSaved: () => void
  onClose: () => void
}

function CorrectionForm({ sheet, onSaved, onClose }: FormProps) {
  const { slot, pupils, late_after_minutes: lateAfter } = sheet
  const save = useAttendanceMutation(correctRollCall)
  const [drafts, setDrafts] = useState<Record<string, MarkDraft>>({})
  const [showsAll, setShowsAll] = useState(false)
  const [reason, setReason] = useState('')
  const errors = extractFieldErrors(save.error)
  const present = pupils.filter((pupil) => pupil.status === 'PRESENT' && !pupil.without_card)
  const visible = pupils.filter((p) => showsAll || p.status !== 'PRESENT' || p.without_card || drafts[p.id])
  const changed = pupils.filter((pupil) => {
    const draft = drafts[pupil.id]
    if (!draft) return false
    return (
      draft.status !== pupil.status ||
      (draft.status === 'LATE' && Number(draft.minutes) !== pupil.late_minutes)
    )
  })
  const isReady = changed.every((p) => {
    const { status, minutes } = drafts[p.id]!
    return status !== 'LATE' || readMinutes(minutes) !== null
  })

  const setDraft = (id: string, draft: MarkDraft) =>
    setDrafts((current) => ({ ...current, [id]: draft }))
  const submit = () =>
    save.mutate(
      {
        id: slot.id!,
        reason: reason.trim(),
        marks: changed.map(({ id }) => {
          const { status, minutes } = drafts[id]!
          return { student: id, status, late_minutes: status === 'LATE' ? Number(minutes) : 0 }
        }),
      },
      {
        onSuccess: () => {
          setDrafts({})
          setReason('')
          onSaved()
        },
      },
    )
  return (
    <SidePanel
      title={`Appel de ${slot.classroom.name}, ${slot.label}`}
      subtitle={`Terminé à ${clock(slot.done_at!)} par ${slot.done_by}`}
      onSubmit={submit}
    >
      {slot.doubt && (
        <p className="text-sm font-medium text-[#a63b00]">
          Appel fait sans réseau. {doubtText(slot.doubt)}.
        </p>
      )}
      {visible.length === 0 && <p className="text-sm">Tous les élèves étaient présents.</p>}
      <ul className="divide-y divide-[var(--color-ruling)]">
        {visible.map((pupil) => (
          <PupilLine
            key={pupil.id}
            pupil={pupil}
            draft={drafts[pupil.id]}
            lateAfter={lateAfter}
            onChange={(draft) => setDraft(pupil.id, draft)}
          />
        ))}
      </ul>
      {present.length > 0 && (
        <button
          type="button"
          aria-expanded={showsAll}
          onClick={() => setShowsAll(!showsAll)}
          className="text-action text-sm text-[var(--color-primary)]"
        >
          {showsAll ? 'Masquer' : 'Voir'}{' '}
          {present.length > 1 ? `les ${present.length} élèves présents` : 'l’élève présent'}
        </button>
      )}
      <ReasonField
        label="Motif de la correction *"
        value={reason}
        error={errors.reason}
        onChange={setReason}
      />
      {save.isError && !errors.reason && (
        <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>
      )}
      {changed.length > 0 && (
        <p aria-live="polite" className="text-sm text-[var(--color-text-muted)]">
          {plural(changed.length, 'élève')} à corriger.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={!changed.length || !isReady || !reason.trim()}
          isLoading={save.isPending}
        >
          Enregistrer la correction
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Annuler
        </Button>
      </div>
    </SidePanel>
  )
}

interface PupilLineProps {
  pupil: PupilMarkDto
  draft?: MarkDraft
  lateAfter: number
  onChange: (draft: MarkDraft) => void
}

function PupilLine({ pupil, draft, lateAfter, onChange }: PupilLineProps) {
  const name = `${pupil.last_name} ${pupil.first_name}`
  const shown = draft ?? { status: pupil.status, minutes: String(pupil.late_minutes || lateAfter) }
  return (
    <li className="space-y-2 py-3">
      <p className="text-sm font-medium">
        {name}
        {pupil.without_card && (
          <span className="font-normal text-[var(--color-text-muted)]">, sans carte</span>
        )}
      </p>
      <MarkButtons
        pupil={name}
        choices={['PRESENT', 'ABSENT', 'LATE']}
        status={shown.status}
        onChoose={(status) => onChange({ ...shown, status })}
      />
      {shown.status === 'LATE' && (
        <MinutesField
          pupil={name}
          value={shown.minutes}
          lateAfter={lateAfter}
          onChange={(minutes) => onChange({ ...shown, minutes })}
        />
      )}
      {draft && draft.status !== pupil.status && (
        <p className="text-xs text-[var(--color-text-muted)]">
          Avant : {markText(pupil.status, pupil.late_minutes).toLowerCase()}
        </p>
      )}
    </li>
  )
}

function History({ corrections }: { corrections: RollCallCorrectionDto[] }) {
  return (
    <section
      aria-labelledby="past-corrections"
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-sm"
    >
      <h2 id="past-corrections" className="text-lg font-semibold">
        Corrections déjà faites
      </h2>
      <ul className="mt-2 divide-y divide-[var(--color-ruling)]">
        {corrections.map((item) => (
          <li key={item.id} className="py-2">
            <p className="text-[var(--color-text-muted)]">
              {dayAndMonth(toIsoDate(new Date(item.created_at)))}, {clock(item.created_at)},{' '}
              {item.corrected_by}
            </p>
            <p>
              {item.student.last_name} {item.student.first_name},{' '}
              {markText(item.old_status, item.old_minutes).toLowerCase()} devient{' '}
              {markText(item.new_status, item.new_minutes).toLowerCase()}. Motif : {item.reason}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
