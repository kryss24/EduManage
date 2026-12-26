const GRADES = [
  ['Français', '15'],
  ['Mathématiques', '14'],
  ['Sciences', '16'],
  ['Anglais', '13'],
] as const

const PAPER = 'relative border border-[#c3cddd] shadow-[0_2px_6px_rgb(3_43_97/0.12)]'

/** Un bulletin, un reçu et un mot de l'école, glissés dans le cahier. */
export function SlippedPapers() {
  return (
    <div role="group" aria-label="Exemples de documents" className="w-full max-w-md">
      <div className={`${PAPER} -rotate-1 rounded-lg bg-white p-5`}>
        <div className="flex items-start justify-between border-b border-[#c3cddd] pb-3">
          <div>
            <p className="font-semibold text-[var(--color-brand-navy)]">Bulletin · Séquence 3</p>
            <p className="text-sm text-[#4b5563]">Awa Ngono, CM2</p>
          </div>
          <span className="flex h-16 w-16 -rotate-12 items-center justify-center rounded-full border-2 border-[#27469b] text-sm font-bold text-[#27469b] outline outline-1 -outline-offset-[6px] outline-[#27469b]">
            Publié
          </span>
        </div>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-[#4b5563]">
              <th scope="col" className="py-1.5 text-left font-medium">
                Matière
              </th>
              <th scope="col" className="py-1.5 text-right font-medium">
                Note
              </th>
            </tr>
          </thead>
          <tbody>
            {GRADES.map(([subject, grade]) => (
              <tr key={subject} className="border-t border-[var(--color-ruling)]">
                <td className="py-1.5">{subject}</td>
                <td className="py-1.5 text-right font-semibold">{grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 flex items-center justify-between border-t border-[#c3cddd] pt-2 font-semibold text-[var(--color-brand-navy)]">
          Moyenne
          <span className="red-ink-circle px-4 py-1.5">14,5 / 20</span>
        </p>
      </div>

      <div
        className={`${PAPER} receipt-edge -mt-2 ml-6 rotate-1 rounded-r-lg bg-[#eef4fc] py-4 pl-7 pr-5 sm:ml-12`}
      >
        <p className="flex items-center justify-between gap-3 text-sm font-semibold">
          Reçu de pension
          <span className="rounded border border-[#c3cddd] bg-white px-2 py-0.5 text-xs text-[var(--color-brand-navy)]">
            Tranche 1
          </span>
        </p>
        <p className="mt-1 text-xl font-bold text-[var(--color-brand-navy)]">25 000 FCFA</p>
        <p className="text-sm text-[#4b5563]">Vingt-cinq mille francs CFA</p>
      </div>

      <p
        className={`${PAPER} mr-8 mt-1 -rotate-1 border-l-4 border-l-[var(--color-accent)] bg-white px-4 py-3 text-sm sm:mr-16`}
      >
        <span className="font-semibold text-[#9a3a00]">Mot aux parents :</span> réunion samedi à 9 h.
      </p>
    </div>
  )
}
