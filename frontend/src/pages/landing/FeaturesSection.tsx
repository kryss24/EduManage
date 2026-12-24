import { FEATURES } from './content'

export function FeaturesSection() {
  return (
    <section
      id="fonctionnalites"
      className="py-16 sm:py-20 bg-[var(--color-surface)] border-b border-[var(--color-border)]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-hover)]">
            Modules intégrés
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">
            Tout ce dont votre établissement a besoin au quotidien
          </h2>
          <p className="text-sm sm:text-base text-[var(--color-text-muted)]">
            Une architecture cohérente qui relie scolarité, pédagogie, comptabilité et communication
            avec les familles.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((feature) => (
            <article
              key={feature.title}
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 space-y-3 hover:border-[var(--color-primary)]/50 hover:shadow-sm transition-all"
            >
              <div
                className="w-10 h-10 rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary-hover)] flex items-center justify-center"
                aria-hidden="true"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {feature.icon}
                </svg>
              </div>
              <h3 className="text-base font-bold text-[var(--color-text)]">{feature.title}</h3>
              <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
