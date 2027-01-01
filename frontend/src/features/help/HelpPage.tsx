import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ParentSheet, SheetTitle } from '../parent/ParentSheet'
import { allGuides, searchGuides, stepCount } from './guides'
import { PrintGuides } from './PrintGuides'
import type { Chapter } from './types'
import { useGuides } from './useGuides'

const INTRO = 'Choisissez ce que vous voulez faire.'

export function HelpPage() {
  const { isParent, chapters, base } = useGuides()
  const [search, setSearch] = useState('')
  if (isParent) return <ParentHelp chapters={chapters} base={base} />

  const found = searchGuides(chapters, search)
  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Aide</h1>
          <p className="mt-1 text-[var(--color-text-muted)]">{INTRO}</p>
        </div>
        <PrintGuides guides={allGuides(chapters)}>Imprimer tout le guide</PrintGuides>
      </div>
      <input
        type="search"
        aria-label="Chercher une tâche"
        placeholder="Chercher une tâche"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="mt-5 min-h-11 w-full rounded-lg border border-[#8fa0b8] bg-white px-4 text-base focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
      />
      <p role="status" className="my-3 text-sm text-[var(--color-text-muted)]">
        {found.length === 0 && 'Aucune tâche ne correspond. Essayez un autre mot.'}
      </p>
      <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
        {found.map((chapter) => (
          <section key={chapter.title}>
            <h2 className="font-cursive pb-2 text-2xl leading-relaxed text-[var(--color-primary)]">
              {chapter.title}
            </h2>
            <ul className="border-t border-[var(--color-border)]">
              {chapter.guides.map((guide) => (
                <li key={guide.slug} className="border-b border-[var(--color-border)]">
                  <Link
                    to={`${base}/${guide.slug}`}
                    className="group flex min-h-11 items-center justify-between gap-4 py-2 focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                  >
                    <span className="decoration-[var(--color-accent)] decoration-2 underline-offset-4 group-hover:underline">
                      {guide.title}
                    </span>
                    <span className="shrink-0 text-sm text-[var(--color-text-muted)]">
                      {stepCount(guide)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-10 border-t border-[var(--color-border)] pt-4 text-sm text-[var(--color-text-muted)]">
        Vous ne trouvez pas ? Écrivez à votre contact EduManage.
      </p>
    </div>
  )
}

function ParentHelp({ chapters, base }: { chapters: Chapter[]; base: string }) {
  return (
    <ParentSheet margin>
      <Link to="/parent/profile" className="text-action text-sm text-[var(--color-action)]">
        ← Profil
      </Link>
      <SheetTitle note={INTRO}>Aide</SheetTitle>
      {chapters.map((chapter) => (
        <section key={chapter.title} className="mt-6">
          <h2 className="font-cursive text-xl leading-relaxed text-[var(--color-brand-navy)]">
            {chapter.title}
          </h2>
          <ul>
            {chapter.guides.map((guide) => (
              <li key={guide.slug} className="border-b border-[var(--color-ruling)]">
                <Link
                  to={`${base}/${guide.slug}`}
                  className="flex min-h-12 items-center text-base focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                >
                  {guide.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </ParentSheet>
  )
}
