import { DemoLink, type DemoTarget } from './DemoLink'

/** Couverture de cahier et sa grande étiquette. */
export function CallToAction({ target, isDemo }: { target: DemoTarget; isDemo: boolean }) {
  return (
    <section
      aria-labelledby="essai-title"
      className="flex justify-center rounded-l-sm rounded-r-xl border-l-[20px] border-[#021d42] bg-[var(--color-brand-navy)] px-4 py-10 shadow-md sm:border-l-[32px] sm:py-16"
    >
      <div className="w-full max-w-xl rounded-md bg-white p-2">
        <div className="rounded-sm border border-[#9fb0c8] px-4 py-8 text-center sm:px-10">
          <h2
            id="essai-title"
            className="font-cursive text-xl leading-[1.9] text-[var(--color-primary)] sm:text-[1.7rem] sm:leading-[1.9]"
          >
            {isDemo ? 'Essayez avec une école fictive' : 'Retrouvez votre école'}
          </h2>
          <p className="mb-6 mt-3 text-[#374151]">
            {isDemo
              ? 'Choisissez un rôle : direction, caisse, enseignant ou parent.'
              : 'Direction, caisse, enseignant ou parent : à chacun son espace.'}
          </p>
          <DemoLink target={target} />
        </div>
      </div>
    </section>
  )
}
