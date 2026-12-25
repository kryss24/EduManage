export function HeroPreview() {
  return (
    <div className="lg:col-span-5">
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-bg)] flex items-center justify-between">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          </div>
          <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
            Aperçu École Les Palmiers · 2025-2026
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
                Recouvrement global
              </p>
              <p className="text-2xl font-extrabold text-[var(--color-primary-hover)] mt-1">87 %</p>
              <div className="mt-2 h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                <div className="h-full w-[87%] bg-[var(--color-primary)] rounded-full" />
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
                Bulletins publiés
              </p>
              <p className="text-2xl font-extrabold text-[var(--color-text)] mt-1">Séquence 1</p>
              <p className="text-[11px] font-medium text-[var(--color-primary-hover)] mt-1">
                Export PDF prêt
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-text)]">
                Dernière quittance scolaire
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-primary-light)] text-[#032b61]">
                VALIDE
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
              <span>Reçu N° EDU-2026-000142</span>
              <span className="font-bold text-[var(--color-text)]">50 000 FCFA</span>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Élève : Jean Ewane (CP1) · Tranche Inscription
            </p>
          </div>

          <div className="rounded-xl bg-[var(--color-primary-light)]/70 border border-[var(--color-primary)]/20 p-3 flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold text-[#032b61]">Espace Parent synchronisé</p>
              <p className="text-[#032b61]">Notes publiées et reçus PDF accessibles</p>
            </div>
            <span className="text-xs font-bold text-[#032b61] shrink-0">360 px ✓</span>
          </div>
        </div>
      </div>
    </div>
  )
}
