import { SlippedPapers } from './SlippedPapers'
import { DemoLink, type DemoTarget } from './DemoLink'

/** Grand cahier à spirale ouvert : le message à gauche, des papiers d'école à droite. */
export function HeroSection({ target, isDemo }: { target: DemoTarget; isDemo: boolean }) {
  return (
    <section
      aria-labelledby="landing-title"
      className="grid overflow-hidden rounded-xl border border-[#c3cddd] bg-white shadow-sm lg:grid-cols-[1fr_28px_1fr]"
    >
      <div className="ruled-sheet px-4 pb-8 pt-8 sm:px-8 sm:pt-16">
        <div className="ruled-margin pl-5 sm:pl-8">
          <h1
            id="landing-title"
            className="font-cursive text-[1.6rem] leading-[64px] text-[var(--color-primary)] sm:text-[2.1rem]"
          >
            Toute votre école, dans un seul cahier.
          </h1>
          <p className="mt-8 max-w-lg text-base leading-8 sm:text-lg sm:leading-8">
            Élèves, notes, bulletins, pensions et salaires : EduManage range la vie de votre école
            primaire au même endroit, et tient les parents informés.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <DemoLink target={target} />
            <a
              href="#fonctionnalites"
              className="bg-white px-1 font-semibold leading-8 text-[var(--color-primary)] underline underline-offset-4 hover:text-[var(--color-brand-navy)]"
            >
              Voir ce que fait EduManage
            </a>
          </div>
          <p className="mt-4 text-sm leading-8 text-[#4b5563]">
            {isDemo
              ? 'Démonstration libre, avec une école fictive.'
              : 'Votre compte est ouvert par votre école.'}
          </p>
        </div>
      </div>
      <div aria-hidden="true" className="landing-spiral hidden lg:block" />
      <div aria-hidden="true" className="notepad-rings border-t border-[#c3cddd] lg:hidden" />
      <div className="ruled-sheet flex items-center justify-center px-5 py-10 sm:px-10">
        <SlippedPapers />
      </div>
    </section>
  )
}
