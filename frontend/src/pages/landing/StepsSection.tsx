import { STEPS } from './content'

export function StepsSection() {
  return (
    <section
      id="apercu"
      className="py-16 sm:py-20 bg-[var(--color-surface)] border-b border-[var(--color-border)]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-hover)]">
            Prise en main fluide
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">
            Opérationnel en trois étapes simples
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {STEPS.map((step) => (
            <div
              key={step.number}
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 space-y-3"
            >
              <span className="inline-block font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[var(--color-primary-light)] text-[#032b61]">
                Étape {step.number}
              </span>
              <h3 className="text-base font-bold text-[var(--color-text)]">{step.title}</h3>
              <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
