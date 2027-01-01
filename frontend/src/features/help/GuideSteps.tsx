import { StepShot } from './StepShot'
import type { Guide } from './types'

/** Étapes numérotées à la main, puis l'encadré « Bon à savoir ». */
export function GuideSteps({ guide, eager }: { guide: Guide; eager?: boolean }) {
  return (
    <>
      <ol>
        {guide.steps.map((step, index) => (
          <li
            key={step.title}
            className="guide-step border-b border-[var(--color-ruling)] py-6 first:pt-0"
          >
            <div className="flex gap-3">
              <span
                aria-hidden="true"
                className="font-cursive w-8 shrink-0 text-2xl leading-8 text-[var(--color-primary)]"
              >
                {index + 1}.
              </span>
              <div className="min-w-0">
                <h2 className="text-lg leading-8 font-semibold">{step.title}</h2>
                <p className="text-[var(--color-text-muted)]">{step.text}</p>
              </div>
            </div>
            {step.shot && (
              <div className="sm:pl-11">
                <StepShot name={step.shot} title={step.title} eager={eager} />
              </div>
            )}
          </li>
        ))}
      </ol>
      {guide.note && (
        <div className="guide-step mt-6 rounded-xl border border-[#c3cddd] bg-[var(--color-primary-light)] p-4">
          <p className="font-semibold text-[var(--color-primary)]">{guide.note.title}</p>
          <p className="mt-1 text-[var(--color-text-muted)]">{guide.note.text}</p>
        </div>
      )}
    </>
  )
}
