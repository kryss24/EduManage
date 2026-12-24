/** Petit tampon encadré de la section linguistique (FR ou EN). */
export function SectionStamp({ section }: { section: 'FR' | 'EN' }) {
  return (
    <span className="inline-block rounded border border-[var(--color-border)] px-1.5 py-0.5 text-xs font-semibold text-[var(--color-brand-navy)]">
      {section}
    </span>
  )
}
