import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { RollCallSlotDto } from '../../api/types/attendance'
import { longDay } from '../../utils/week'

interface Props {
  slot?: RollCallSlotDto
  back: { to: string; label: string }
  /** Page de cahier, avec sa marge */
  isNotebook?: boolean
  children: ReactNode
}

/** Haut de la feuille d'appel : retour, titre, cours et date. */
export function SheetFrame({ slot, back, isNotebook = false, children }: Props) {
  const content = (
    <>
      <Link to={back.to} className="text-action text-sm text-[var(--color-primary)]">
        ← {back.label}
      </Link>
      <h1 className={`text-[2rem] ${isNotebook ? 'mb-2' : 'mb-4'}`}>Appel</h1>
      {slot && (
        <>
          <p className="font-bold">
            {slot.label}, {slot.classroom.name}
          </p>
          <p className="text-sm text-[var(--color-text-muted)] first-letter:uppercase">
            {longDay(slot.date)}, {slot.start_time} - {slot.end_time}
          </p>
        </>
      )}
      {children}
    </>
  )
  if (!isNotebook) return content
  return (
    <div className="ruled-sheet rounded-t-xl border border-b-0 border-[var(--color-border)]">
      <div className="ruled-margin ml-5 pt-4 pr-3 pl-3 sm:ml-10 sm:px-5">{content}</div>
    </div>
  )
}
