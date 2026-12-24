export type RoleTabId = 'admin' | 'cashier' | 'teacher' | 'parent'

export interface RoleTabContent {
  id: RoleTabId
  label: string
  headline: string
  summary: string
  highlights: ReadonlyArray<string>
  metricLabel: string
  metricValue: string
}

export const ROLE_TABS: ReadonlyArray<RoleTabContent> = [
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

export const FEATURES = [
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

export const STEPS = [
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

export const FAQS = [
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
      'Cliquez sur « Tester la démo » ou « Connexion » : des comptes de démonstration préremplis (Direction, Caissier, Enseignant, Parent) sont disponibles sur la page de connexion.',
  },
] as const
