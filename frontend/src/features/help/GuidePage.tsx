import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { EmptyState } from '../../components/ui'
import { ParentSheet } from '../parent/ParentSheet'
import { allGuides } from './guides'
import { GuideSteps } from './GuideSteps'
import { PrintGuides } from './PrintGuides'
import type { Chapter, Guide } from './types'
import { useGuides } from './useGuides'

const OPEN_CLASS =
  'flex min-h-11 items-center justify-center rounded-lg bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]'

export function GuidePage() {
  const { slug } = useParams()
  const { isParent, chapters, base } = useGuides()
  const guides = allGuides(chapters)
  const position = guides.findIndex((guide) => guide.slug === slug)
  const guide = guides[position]
  const chapter = chapters.find((item) => item.guides.some((entry) => entry.slug === slug))

  const Frame = isParent ? ParentFrame : AppFrame
  if (!guide || !chapter) {
    return (
      <Frame>
        <BackLink base={base} />
        <EmptyState title="Ce guide n’existe pas dans votre espace." />
      </Frame>
    )
  }
  const next = guides[position + 1]
  return (
    <Frame>
      <BackLink base={base} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1
            className={
              isParent
                ? 'font-cursive text-2xl leading-relaxed text-[var(--color-brand-navy)]'
                : 'text-2xl font-bold sm:text-3xl'
            }
          >
            {guide.title}
          </h1>
          <p className="mt-1 text-[var(--color-text-muted)]">{guide.subtitle}</p>
        </div>
        <div className="flex gap-3">
          <PrintGuides guides={[guide]}>Imprimer</PrintGuides>
          {!isParent && (
            <Link to={guide.open.to} className={`${OPEN_CLASS} max-sm:hidden`}>
              {guide.open.label}
            </Link>
          )}
        </div>
      </div>
      <div className={isParent ? 'mt-6' : 'mt-8 grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)]'}>
        {!isParent && <ChapterLinks chapter={chapter} base={base} current={guide} />}
        <div>
          <GuideSteps guide={guide} />
          <Link to={guide.open.to} className={`mt-6 ${OPEN_CLASS} ${isParent ? '' : 'sm:hidden'}`}>
            {guide.open.label}
          </Link>
          {next && (
            <p className="mt-6 text-center sm:text-left">
              <Link
                to={`${base}/${next.slug}`}
                className="inline-flex min-h-11 items-center font-medium text-[var(--color-action)] hover:underline"
              >
                Guide suivant : {next.title}
              </Link>
            </p>
          )}
        </div>
      </div>
    </Frame>
  )
}

function AppFrame({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-5xl">{children}</div>
}

function ParentFrame({ children }: { children: ReactNode }) {
  return <ParentSheet margin>{children}</ParentSheet>
}

function BackLink({ base }: { base: string }) {
  return (
    <Link to={base} className="text-action text-sm text-[var(--color-action)]">
      ← Toute l’aide
    </Link>
  )
}

/** Sommaire du chapitre, seulement sur grand écran. */
function ChapterLinks({
  chapter,
  base,
  current,
}: {
  chapter: Chapter
  base: string
  current: Guide
}) {
  return (
    <nav aria-label={chapter.title} className="hidden lg:block">
      <p className="font-cursive border-b border-[var(--color-border)] pb-2 text-xl leading-relaxed text-[var(--color-primary)]">
        {chapter.title}
      </p>
      <ul className="mt-2">
        {chapter.guides.map((guide) => (
          <li key={guide.slug}>
            <Link
              to={`${base}/${guide.slug}`}
              aria-current={guide === current ? 'page' : undefined}
              className="flex min-h-10 items-center hover:underline"
            >
              <span className={guide === current ? 'highlighter font-bold' : ''}>
                {guide.title}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
