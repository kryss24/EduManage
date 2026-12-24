import { FAQS } from './content'

export function FaqSection() {
  return (
    <section
      id="faq"
      className="py-16 sm:py-20 bg-[var(--color-bg)] border-b border-[var(--color-border)]"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="text-center space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-hover)]">
            Questions fréquentes
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">
            Tout savoir sur EduManage
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq) => (
            <details
              key={faq.question}
              className="group rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
            >
              <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-[var(--color-text)]">
                <span>{faq.question}</span>
                <span
                  className="text-[var(--color-primary-hover)] font-bold transition-transform group-open:rotate-45 shrink-0"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm text-[var(--color-text-muted)] leading-relaxed">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
