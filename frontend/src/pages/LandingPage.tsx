import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { BrandLogo } from '../components/BrandLogo'
import { getDefaultHomeRoute } from '../config/navigation'

type RoleTabId = 'admin' | 'cashier' | 'teacher' | 'parent'

interface RoleTabContent {
  id: RoleTabId
  label: string
  headline: string
  summary: string
  highlights: ReadonlyArray<string>
  metricLabel: string
  metricValue: string
}

const ROLE_TABS: ReadonlyArray<RoleTabContent> = [
  {
    id: 'admin',
    label: 'Direction',
    headline: 'Pilotez l’établissement en temps réel, de l’inscription aux bulletins.',
    summary:
      'Centralisez classes, emplois du temps d’évaluation, validation des notes, suivi financier et gestion des équipes sans tableurs dispersés.',
    highlights: [
      'Import Excel massif des élèves, enseignants et matières avec modèles prêts à l’emploi',
      'Workflow de publication des notes contrôlé (Soumis → Validé → Publié)',
      'Vue complète sur le recouvrement, les impayés et les salaires versés',
    ],
    metricLabel: 'Visibilité globale',
    metricValue: '100 % centralisée',
  },
  {
    id: 'cashier',
    label: 'Économat & Caisse',
    headline: 'Encaissez les pensions sans erreur ni doublon, avec quittance officielle.',
    summary:
      'Suivez chaque tranche par élève, générez des reçus scolaires imprimables et PDF certifiés, et versez les salaires enseignants en toute traçabilité.',
    highlights: [
      'Protection anti-doublon par clé d’idempotence et contrôle du plafond restant',
      'Reçus scolaires officiels avec montant en toutes lettres, visa et téléchargement PDF',
      'Journal comptable immuable : aucune suppression, annulation tracée avec motif',
    ],
    metricLabel: 'Erreurs de double saisie',
    metricValue: '0 doublon',
  },
  {
    id: 'teacher',
    label: 'Enseignant',
    headline: 'Saisissez vos notes rapidement et suivez la réussite de vos classes.',
    summary:
      'Accédez uniquement aux classes et matières qui vous sont affectées, saisissez les évaluations par séquence et consultez le taux de réussite.',
    highlights: [
      'Grille de saisie clavier fluide avec sauvegarde brouillon et soumission directe',
      'Calcul automatique des moyennes, classements et taux de réussite par classe',
      'Accès direct aux bulletins PDF de vos élèves dès publication',
    ],
    metricLabel: 'Gain de temps trimestriel',
    metricValue: '3x plus rapide',
  },
  {
    id: 'parent',
    label: 'Parent & Tuteur',
    headline: 'Suivez la scolarité et les paiements de vos enfants depuis votre téléphone.',
    summary:
      'Un espace mobile-first (360 px) pensé pour consulter les notes publiées, télécharger les reçus PDF et contacter l’école.',
    highlights: [
      'Sélecteur multi-enfants clair et cloisonnement strict sur les résultats publiés',
      'Notes, moyenne et rang en ligne, reçus de scolarité en PDF',
      'Notifications d’établissement et messagerie d’assistance intégrée',
    ],
    metricLabel: 'Expérience mobile',
    metricValue: 'Optimisée 360 px',
  },
]

const FEATURES = [
  {
    title: 'Élèves & Inscriptions',
    description:
      'Dossiers complets, matricules automatiques, tuteurs rattachés, photos et import Excel groupé pour la rentrée.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
      />
    ),
  },
  {
    title: 'Notes & Bulletins PDF',
    description:
      'Saisie par séquence, workflow de validation par la direction et export PDF individuel ou groupé par classe.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    ),
  },
  {
    title: 'Pensions & Quittances',
    description:
      'Tranches configurables par classe, encaissement sécurisé en FCFA, reçus scolaires imprimables et alertes de retard.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
      />
    ),
  },
  {
    title: 'Salaires & Rapports',
    description:
      'Versement mensuel des salaires enseignants, suivi des entrées/sorties, graphiques de recouvrement et export CSV.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
      />
    ),
  },
  {
    title: 'Portail Parent Mobile',
    description:
      'Interface fluide sur smartphone (360 px) : notes publiées, reçus PDF, notifications et assistance directe.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
      />
    ),
  },
  {
    title: 'Multi-écoles & Sécurité',
    description:
      'Isolation stricte par établissement, droits par rôle (RBAC), confidentialité des salaires et journalisation complète.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
      />
    ),
  },
] as const

const STEPS = [
  {
    number: '01',
    title: 'Structurez votre établissement',
    description:
      'Créez l’année scolaire, les séquences, les niveaux, les classes et les échéanciers de scolarité en quelques minutes.',
  },
  {
    number: '02',
    title: 'Importez vos listes via Excel',
    description:
      'Téléchargez les modèles Excel préformatés pour intégrer élèves, enseignants et matières sans ressaisie manuelle.',
  },
  {
    number: '03',
    title: 'Gérez le quotidien en toute confiance',
    description:
      'Encaissez avec quittances PDF, validez et publiez les bulletins, et offrez aux parents un suivi transparent.',
  },
] as const

const FAQS = [
  {
    question: 'Comment fonctionne la gestion des paiements et des reçus ?',
    answer:
      'Chaque encaissement est enregistré en entiers FCFA avec une clé d’idempotence anti-doublon. Un reçu officiel de scolarité avec numéro unique, montant en toutes lettres et visa de l’économat est immédiatement imprimable et téléchargeable en PDF.',
  },
  {
    question: 'Les parents voient-ils les notes avant leur validation officielle ?',
    answer:
      'Non. Tant qu’une séquence n’est pas passée au statut Publié par la direction, les notes restent invisibles côté parent. Après publication, les parents consultent les résultats en ligne ; le bulletin PDF est remis par l’école.',
  },
  {
    question: 'Peut-on gérer plusieurs établissements ou sections (francophone / anglophone) ?',
    answer:
      'Oui. Chaque école dispose de son propre espace isolé, de son fuseau horaire pour le calcul des retards de paiement, et chaque enseignant ou classe peut être rattaché à la section FR ou EN.',
  },
  {
    question: 'Comment tester immédiatement la plateforme ?',
    answer:
      'Cliquez sur « Tester la démo » ou « Connexion » : des comptes de démonstration préremplis (Super Admin, Direction, Caissier, Enseignant, Parent) sont disponibles sur la page de connexion.',
  },
] as const

export function LandingPage() {
  const { isAuthenticated, user } = useAuth()
  const [activeRole, setActiveRole] = useState<RoleTabId>('admin')

  const selectedTab = ROLE_TABS.find((t) => t.id === activeRole) ?? ROLE_TABS[0]!
  const primaryDestination = isAuthenticated && user ? getDefaultHomeRoute(user.role) : '/login'
  const primaryLabel = isAuthenticated && user ? 'Accéder à mon espace' : 'Tester la démo'

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Barre de navigation sticky */}
      <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-lg">
            <BrandLogo />
          </Link>

          <nav
            aria-label="Navigation d’accueil"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--color-text-muted)]"
          >
            <a href="#fonctionnalites" className="hover:text-[var(--color-text)] transition-colors">
              Fonctionnalités
            </a>
            <a href="#roles" className="hover:text-[var(--color-text)] transition-colors">
              Espaces par rôle
            </a>
            <a href="#apercu" className="hover:text-[var(--color-text)] transition-colors">
              Déploiement
            </a>
            <a href="#faq" className="hover:text-[var(--color-text)] transition-colors">
              Questions fréquentes
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {!isAuthenticated && (
              <Link
                to="/login"
                className="hidden sm:inline-flex items-center px-3.5 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] rounded-lg transition-colors"
              >
                Connexion
              </Link>
            )}
            <Link
              to={primaryDestination}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary-hover)] text-white hover:bg-[#021d42] transition-colors shadow-xs"
            >
              <span>{primaryLabel}</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Section Hero */}
        <section className="relative overflow-hidden border-b border-[var(--color-border)] bg-gradient-to-b from-[var(--color-surface)] to-[var(--color-bg)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary-light)] text-[#032b61] text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-[var(--color-primary)]" aria-hidden="true" />
                <span>Gestion scolaire tout-en-un · Établissements primaires &amp; secondaires</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--color-text)] leading-[1.12]">
                Pilotez votre établissement scolaire avec{' '}
                <span className="text-[var(--color-primary-hover)]">clarté et sérénité</span>.
              </h1>

              <p className="text-base sm:text-lg text-[var(--color-text-muted)] max-w-2xl leading-relaxed">
                Inscriptions, notes et bulletins PDF, encaissements de pensions en FCFA, salaires
                enseignants et portail parent mobile : EduManage réunit toute la vie scolaire dans
                une interface rapide, structurée et sécurisée.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={primaryDestination}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-semibold bg-[var(--color-primary-hover)] text-white hover:bg-[#021d42] transition-all shadow-sm"
                >
                  <span>{isAuthenticated ? 'Ouvrir mon tableau de bord' : 'Lancer la démo interactive'}</span>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Link>
                <a
                  href="#fonctionnalites"
                  className="inline-flex items-center justify-center px-5 py-3 rounded-xl text-sm sm:text-base font-medium border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors"
                >
                  Explorer les modules
                </a>
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[var(--color-border)]">
                <div>
                  <dt className="text-xs text-[var(--color-text-muted)]">Espaces dédiés</dt>
                  <dd className="text-lg font-bold text-[var(--color-text)]">5 rôles</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--color-text-muted)]">Devise native</dt>
                  <dd className="text-lg font-bold text-[var(--color-text)]">FCFA entier</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--color-text-muted)]">Documents</dt>
                  <dd className="text-lg font-bold text-[var(--color-text)]">PDF &amp; Excel</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--color-text-muted)]">Portail parent</dt>
                  <dd className="text-lg font-bold text-[var(--color-text)]">Mobile 360 px</dd>
                </div>
              </dl>
            </div>

            {/* Aperçu visuel produit */}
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
                      <p className="text-2xl font-extrabold text-[var(--color-primary-hover)] mt-1">
                        87 %
                      </p>
                      <div className="mt-2 h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                        <div className="h-full w-[87%] bg-[var(--color-primary)] rounded-full" />
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                      <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
                        Bulletins publiés
                      </p>
                      <p className="text-2xl font-extrabold text-[var(--color-text)] mt-1">
                        Séquence 1
                      </p>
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
          </div>
        </section>

        {/* Section Fonctionnalités */}
        <section id="fonctionnalites" className="py-16 sm:py-20 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-hover)]">
                Modules intégrés
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">
                Tout ce dont votre établissement a besoin au quotidien
              </h2>
              <p className="text-sm sm:text-base text-[var(--color-text-muted)]">
                Une architecture cohérente qui relie scolarité, pédagogie, comptabilité et
                communication avec les familles.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURES.map((feature) => (
                <article
                  key={feature.title}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 space-y-3 hover:border-[var(--color-primary)]/50 hover:shadow-sm transition-all"
                >
                  <div
                    className="w-10 h-10 rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary-hover)] flex items-center justify-center"
                    aria-hidden="true"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      {feature.icon}
                    </svg>
                  </div>
                  <h3 className="text-base font-bold text-[var(--color-text)]">{feature.title}</h3>
                  <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
                    {feature.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section Espaces par Rôle */}
        <section id="roles" className="py-16 sm:py-20 bg-[var(--color-bg)] border-b border-[var(--color-border)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-hover)]">
                Expérience ciblée
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">
                Chaque acteur accède exactement à ses outils
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Choisir un profil utilisateur"
              className="flex flex-wrap gap-2"
            >
              {ROLE_TABS.map((tab) => {
                const isSelected = tab.id === activeRole
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveRole(tab.id)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                      isSelected
                        ? 'bg-[var(--color-primary-hover)] text-white shadow-xs'
                        : 'bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div
              role="tabpanel"
              aria-label={selectedTab.label}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-xs"
            >
              <div className="lg:col-span-8 space-y-4">
                <h3 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
                  {selectedTab.headline}
                </h3>
                <p className="text-sm sm:text-base text-[var(--color-text-muted)] leading-relaxed">
                  {selectedTab.summary}
                </p>
                <ul className="space-y-2.5 pt-1">
                  {selectedTab.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[var(--color-text)]">
                      <svg
                        className="w-5 h-5 text-[var(--color-primary-hover)] shrink-0 mt-0.5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-5 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[var(--color-text-muted)]">
                    {selectedTab.metricLabel}
                  </p>
                  <p className="text-2xl font-extrabold text-[var(--color-primary-hover)] mt-1">
                    {selectedTab.metricValue}
                  </p>
                </div>
                <Link
                  to={primaryDestination}
                  className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-semibold bg-[var(--color-primary-hover)] text-white hover:bg-[#021d42] transition-colors"
                >
                  Essayer l’espace {selectedTab.label}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Section Mise en place rapide */}
        <section id="apercu" className="py-16 sm:py-20 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-hover)]">
                Prise en main fluide
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">
                Opérationnel en trois étapes simples
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {STEPS.map((step) => (
                <div
                  key={step.number}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 space-y-3"
                >
                  <span className="inline-block font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[var(--color-primary-light)] text-[#032b61]">
                    Étape {step.number}
                  </span>
                  <h3 className="text-base font-bold text-[var(--color-text)]">{step.title}</h3>
                  <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section FAQ */}
        <section id="faq" className="py-16 sm:py-20 bg-[var(--color-bg)] border-b border-[var(--color-border)]">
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

        {/* Bannière CTA finale */}
        <section className="py-14 bg-[var(--color-surface)]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="rounded-2xl bg-[#032b61] text-white p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <h2 className="text-2xl sm:text-3xl font-bold">
                  Prêt à moderniser la gestion de votre école ?
                </h2>
                <p className="text-sm sm:text-base text-blue-100">
                  Accédez dès maintenant à l’environnement de démonstration complet avec données
                  réalistes et tous les profils utilisateurs.
                </p>
              </div>
              <Link
                to={primaryDestination}
                className="shrink-0 inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-white text-[#032b61] hover:bg-blue-50 transition-colors"
              >
                <span>{primaryLabel}</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--color-text-muted)]">
          <div className="flex items-center gap-3">
            <BrandLogo compact />
            <span>· Plateforme de gestion des établissements scolaires</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#fonctionnalites" className="hover:text-[var(--color-text)]">
              Fonctionnalités
            </a>
            <a href="#roles" className="hover:text-[var(--color-text)]">
              Rôles
            </a>
            <Link to="/login" className="hover:text-[var(--color-text)] font-medium">
              Connexion
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
