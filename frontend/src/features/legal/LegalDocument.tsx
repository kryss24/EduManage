import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import logoUrl from '../../assets/logo.webp'
import { useAuth } from '../../auth/AuthContext'
import { getDefaultHomeRoute } from '../../config/navigation'
import { LEGAL_PAGES, LEGAL_VERSION } from './pages'

export interface LegalSection {
  title: string
  content: ReactNode
}

function LegalHeader() {
  const { isAuthenticated, user } = useAuth()
  const isOpen = isAuthenticated && user
  return (
    <header className="border-b border-[#c3cddd] bg-white">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="shrink-0 rounded focus-visible:outline-2">
          <img src={logoUrl} alt="EduManage, accueil" className="h-10 w-auto" />
        </Link>
        <div className="flex items-center gap-4 sm:gap-6">
          <Link to="/" className="hidden text-sm text-[#4b5563] hover:underline sm:inline">
            Retour à l’accueil
          </Link>
          <Link
            to={isOpen ? getDefaultHomeRoute(user.role) : '/login'}
            className="rounded-lg bg-[var(--color-brand-navy)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--color-primary)]"
          >
            {isOpen ? 'Mon espace' : 'Se connecter'}
          </Link>
        </div>
      </div>
    </header>
  )
}

function LegalTabs() {
  return (
    <nav
      aria-label="Documents légaux"
      className="mb-6 flex flex-wrap gap-x-2 border-b border-[#c3cddd] sm:mb-8"
    >
      {LEGAL_PAGES.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `px-3 py-3 text-sm sm:px-4 ${
              isActive
                ? 'font-semibold text-[var(--color-brand-navy)] shadow-[inset_0_-4px_0_rgb(249_102_4/0.35)]'
                : 'text-[#4b5563] hover:text-[var(--color-brand-navy)]'
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

function Brief({ lines }: { lines: string[] }) {
  return (
    <section
      aria-labelledby="en-bref"
      className="mb-8 rounded-xl border border-[#c3cddd] bg-white p-5 sm:p-6"
    >
      <h2 id="en-bref" className="font-cursive mb-3 text-xl leading-loose text-[var(--color-primary)]">
        En bref
      </h2>
      <ul className="grid gap-3 text-sm sm:grid-cols-2">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-2.5">
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]"
            >
              <circle cx="10" cy="10" r="8" />
              <path d="m6.5 10.2 2.4 2.4 4.6-5" />
            </svg>
            {line}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Présentation commune des documents légaux : résumé, sommaire et texte sur papier réglé. */
export function LegalDocument({
  title,
  brief,
  note,
  sections,
}: {
  title: string
  brief: string[]
  note?: ReactNode
  sections: LegalSection[]
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      <LegalHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <LegalTabs />
        <h1 className="font-cursive text-3xl leading-relaxed text-[var(--color-primary)] sm:text-4xl sm:leading-relaxed">
          {title}
        </h1>
        <div className="mt-2 mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-[#c3cddd] pb-4">
          <p className="text-sm text-[#4b5563]">{LEGAL_VERSION}</p>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print min-h-11 cursor-pointer rounded-lg border border-[#c3cddd] bg-white px-4 text-sm font-medium hover:bg-[var(--color-primary-light)]"
          >
            Imprimer
          </button>
        </div>
        <Brief lines={brief} />
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <nav
            aria-labelledby="sommaire"
            className="rounded-xl border border-[#c3cddd] bg-white p-5 lg:sticky lg:top-8 lg:col-span-4"
          >
            <h2 id="sommaire" className="mb-2 text-sm font-semibold text-[var(--color-brand-navy)]">
              Sommaire
            </h2>
            <ol className="text-sm text-[#4b5563]">
              {sections.map((section, index) => (
                <li key={section.title}>
                  <a
                    href={`#section-${index + 1}`}
                    className="block py-1.5 hover:text-[var(--color-primary)] hover:underline"
                  >
                    {index + 1}. {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <article className="ruled-sheet min-w-0 rounded-xl border border-[#c3cddd] lg:col-span-8">
            <div className="ruled-margin ml-4 space-y-8 py-8 pr-4 pl-4 sm:ml-10 sm:pr-6 sm:pl-10">
              {note && (
                <p className="rounded-r-lg border-l-[3px] border-[var(--color-accent)] bg-[#fff1e8] p-4 text-sm font-medium">
                  {note}
                </p>
              )}
              {sections.map((section, index) => (
                <section key={section.title} id={`section-${index + 1}`} className="scroll-mt-8">
                  <h2 className="font-cursive mb-2 text-xl leading-loose text-[var(--color-primary)]">
                    {index + 1}. {section.title}
                  </h2>
                  <div className="space-y-4 leading-8">{section.content}</div>
                </section>
              ))}
            </div>
          </article>
        </div>
      </main>
      <footer className="border-t border-[#c3cddd] bg-white">
        <LegalLinks className="mx-auto max-w-5xl px-4 py-6 sm:px-6" />
      </footer>
    </div>
  )
}

export function LegalLinks({ className = '' }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#4b5563] ${className}`}>
      {LEGAL_PAGES.map(({ to, label }) => (
        <li key={to}>
          <Link to={to} className="hover:underline">
            {label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Tableau posé sur la feuille. Sur un petit écran, chaque ligne se lit de haut en bas. */
export function LegalTable({
  label,
  head,
  rows,
}: {
  label: string
  head: string[]
  rows: string[][]
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#c3cddd] bg-white leading-normal">
      <table aria-label={label} className="w-full text-left text-sm max-sm:block">
        <thead className="border-b border-[#c3cddd] bg-[#eff4ff] text-[var(--color-brand-navy)] max-sm:sr-only">
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-4 py-3 font-semibold">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#c3cddd] max-sm:block">
          {rows.map(([first, ...others]) => (
            <tr key={first} className="align-top max-sm:block max-sm:space-y-1 max-sm:p-4">
              <th scope="row" className="font-semibold max-sm:block sm:px-4 sm:py-3">
                {first}
              </th>
              {others.map((cell, index) => (
                <td key={cell} className="max-sm:block sm:px-4 sm:py-3">
                  <span aria-hidden="true" className="text-[#4b5563] sm:hidden">
                    {head[index + 1]} :{' '}
                  </span>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
