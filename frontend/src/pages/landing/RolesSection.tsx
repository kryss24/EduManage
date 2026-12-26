import { useRef, useState, type KeyboardEvent } from 'react'
import { ROLE_BOOKS } from './content'
import { DemoLink, type DemoTarget } from './DemoLink'
import { LandingSection } from './SchoolSections'

const KEY_STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }

/** Quatre cahiers de couleur : en ouvrir un montre ce que voit ce rôle. */
export function RolesSection({ target }: { target: DemoTarget }) {
  const [selected, setSelected] = useState(0)
  const books = useRef<Array<HTMLButtonElement | null>>([])
  const book = ROLE_BOOKS[selected]!

  function moveWithArrows(event: KeyboardEvent) {
    const step = KEY_STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const next = (selected + step + ROLE_BOOKS.length) % ROLE_BOOKS.length
    setSelected(next)
    books.current[next]?.focus()
  }

  return (
    <LandingSection id="pour-qui" title="Pour qui ?">
      <div
        role="tablist"
        aria-label="Choisir un cahier"
        onKeyDown={moveWithArrows}
        className="grid grid-cols-2 items-end gap-4 pt-3 sm:gap-6 md:grid-cols-4"
      >
        {ROLE_BOOKS.map((item, index) => {
          const isSelected = index === selected
          return (
            <button
              key={item.id}
              ref={(element) => {
                books.current[index] = element
              }}
              type="button"
              role="tab"
              id={`cahier-${item.id}`}
              aria-selected={isSelected}
              aria-controls="cahier-ouvert"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setSelected(index)}
              style={{ backgroundColor: item.cover, borderLeftColor: item.spine }}
              className={`flex h-32 cursor-pointer items-center rounded-l-sm rounded-r-xl border-l-[18px] px-2.5 shadow-md focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-primary)] motion-safe:transition-transform sm:h-48 lg:px-6 ${
                isSelected
                  ? '-translate-y-3 ring-3 ring-[var(--color-accent)] ring-offset-2'
                  : 'hover:-translate-y-1.5'
              }`}
            >
              <span className="font-cursive w-full rounded-sm bg-white py-2 text-center text-sm leading-[1.9] text-[var(--color-brand-navy)] lg:text-lg lg:leading-[1.9]">
                {item.label}
              </span>
            </button>
          )
        })}
      </div>

      <div
        id="cahier-ouvert"
        role="tabpanel"
        aria-labelledby={`cahier-${book.id}`}
        className="ruled-sheet mt-6 rounded-xl border border-[#c3cddd] px-4 py-8 shadow-sm sm:px-8"
      >
        <div className="ruled-margin pl-5 sm:pl-8">
          <h3 className="text-xl font-bold leading-8 text-[var(--color-brand-navy)]">
            {book.title}
          </h3>
          <ul className="mt-8">
            {book.points.map((point) => (
              <li key={point} className="flex gap-3 text-lg leading-8">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="mt-2 h-4 w-4 shrink-0 fill-none stroke-[var(--color-accent)] stroke-[2.5]"
                >
                  <path d="M2 11c2 2 3 4 4 7C9 11 13 5 19 1" strokeLinecap="round" />
                </svg>
                {point}
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <DemoLink target={target} />
          </div>
        </div>
      </div>
    </LandingSection>
  )
}
