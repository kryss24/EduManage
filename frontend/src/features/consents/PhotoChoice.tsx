import { useId } from 'react'
import type { ChildPhotoConsentDto, PhotoChoices, PhotoConsent } from '../../api/types/legal'

const OPTIONS: [PhotoConsent, string][] = [
  ['ALLOWED', 'J’autorise l’école à utiliser sa photo'],
  ['REFUSED', 'Je ne l’autorise pas'],
]

/** Une question par enfant : deux réponses de même poids, aucune cochée d'avance. */
export function PhotoChoiceList({
  childrenList,
  choices,
  disabled,
  onChange,
}: {
  childrenList: ChildPhotoConsentDto[]
  /** Réponses données ici, avant celles déjà enregistrées. */
  choices: PhotoChoices
  disabled?: boolean
  onChange: (studentId: string, choice: PhotoConsent) => void
}) {
  const id = useId()
  return (
    <div className="space-y-5">
      <p className="text-sm">
        Elle sert à son dossier, à son bulletin et à sa carte d’élève, si l’école en fait. Sans votre
        accord, ils sont faits sans photo.
      </p>
      {childrenList.map((child) => {
        const value = choices[child.student_id] ?? child.photo_consent
        return (
          <fieldset key={child.student_id} disabled={disabled} className="space-y-2.5">
            <legend className="mb-2 text-sm font-semibold">{child.first_name}</legend>
            {OPTIONS.map(([option, label]) => (
              <label
                key={option}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-[#c3cddd] bg-white p-3 text-sm hover:bg-[var(--color-primary-light)]"
              >
                <input
                  type="radio"
                  name={`${id}-${child.student_id}`}
                  checked={value === option}
                  onChange={() => onChange(child.student_id, option)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-primary)]"
                />
                {label}
              </label>
            ))}
          </fieldset>
        )
      })}
    </div>
  )
}
