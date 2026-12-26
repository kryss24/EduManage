import type { ReactNode } from 'react'
import { CONTENTS, QUESTIONS, STEPS } from './content'

export function LandingSection({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <h2
        id={`${id}-title`}
        className="font-cursive mb-5 text-2xl leading-[1.9] text-[var(--color-primary)] sm:text-3xl sm:leading-[1.9]"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Sommaire d'un cahier : ce que fait l'application. */
export function ContentsSection() {
  return (
    <LandingSection id="fonctionnalites" title="Ce que fait EduManage">
      <div className="ruled-sheet rounded-xl border border-[#c3cddd] px-4 py-8 shadow-sm sm:px-8">
        <dl className="ruled-margin grid gap-x-14 gap-y-8 pl-5 sm:pl-8 md:grid-cols-2">
          {CONTENTS.map((entry) => (
            <div key={entry.title}>
              <dt className="flex items-baseline gap-2 text-lg font-semibold leading-8 text-[var(--color-brand-navy)]">
                {entry.title}
                <span
                  aria-hidden="true"
                  className="flex-1 border-b-2 border-dotted border-[#9fb0c8]"
                />
              </dt>
              <dd className="leading-8 text-[#374151]">{entry.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </LandingSection>
  )
}

export function StepsSection() {
  return (
    <LandingSection id="rentree" title="La rentrée en 3 étapes">
      <ol className="grid divide-y divide-[#c3cddd] overflow-hidden rounded-xl border border-[#c3cddd] bg-white shadow-sm md:grid-cols-3 md:divide-x md:divide-y-0">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-5 p-6 sm:p-8 md:block">
            <span
              aria-hidden="true"
              className="font-cursive block text-4xl leading-[1.5] text-[var(--color-accent)]"
            >
              {index + 1}
            </span>
            <div>
              <h3 className="text-lg font-semibold text-[var(--color-brand-navy)] md:mt-2">
                {step.title}
              </h3>
              <p className="mt-1 leading-7 text-[#374151]">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </LandingSection>
  )
}

export function QuestionsSection() {
  return (
    <LandingSection id="questions" title="Vos questions">
      <div className="ruled-sheet overflow-hidden rounded-xl border border-[#c3cddd] shadow-sm">
        <div className="ruled-margin ml-4 py-4 sm:ml-8">
          {QUESTIONS.map((item, index) => (
            <details key={item.question} open={index === 0} className="group px-4 sm:px-8">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 font-semibold leading-8 text-[var(--color-brand-navy)] hover:text-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
                {item.question}
                <span aria-hidden="true" className="text-xl">
                  <span className="group-open:hidden">+</span>
                  <span className="hidden group-open:inline">−</span>
                </span>
              </summary>
              <p className="-mt-4 pb-12 leading-8 text-[#374151]">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </LandingSection>
  )
}
