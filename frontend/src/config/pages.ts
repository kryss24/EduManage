/** Adresse publique du site, à changer avec le nom de domaine (`VITE_SITE_URL`). */
export const SITE_URL = (
  import.meta.env.VITE_SITE_URL || 'https://edumanage-sepia-seven.vercel.app'
).replace(/\/$/, '')

export interface PublicPage {
  path: string
  /** Fichier HTML créé à la construction, avec son titre et sa description. */
  file: string
  title: string
  description: string
  /** Affichée par les moteurs de recherche et listée dans `sitemap.xml`. */
  indexed: boolean
}

export const PUBLIC_PAGES: readonly PublicPage[] = [
  {
    path: '/',
    file: 'accueil.html',
    title: 'EduManage, la gestion des écoles primaires',
    description:
      'Élèves, notes, bulletins, pensions et salaires au même endroit. Les parents suivent la scolarité depuis leur téléphone. Démonstration libre.',
    indexed: true,
  },
  {
    path: '/confidentialite',
    file: 'confidentialite.html',
    title: 'Politique de confidentialité | EduManage',
    description:
      'Les informations gardées par EduManage, à quoi elles servent, qui peut les voir, et comment demander à les corriger.',
    indexed: true,
  },
  {
    path: '/cookies',
    file: 'cookies.html',
    title: 'Cookies | EduManage',
    description:
      'Un cookie pour rester connecté, aucune publicité, aucune mesure d’audience. La liste de ce qui est gardé sur votre appareil.',
    indexed: true,
  },
  {
    path: '/conditions-utilisation',
    file: 'conditions-utilisation.html',
    title: 'Conditions d’utilisation | EduManage',
    description:
      'Les règles d’utilisation d’EduManage pour les écoles, les enseignants et les parents.',
    indexed: true,
  },
  {
    path: '/mentions-legales',
    file: 'mentions-legales.html',
    title: 'Mentions légales | EduManage',
    description: 'Qui édite EduManage, où le site est hébergé et comment nous écrire.',
    indexed: true,
  },
  {
    path: '/login',
    file: 'login.html',
    title: 'Connexion | EduManage',
    description: 'Connectez-vous à votre espace : direction, caisse, enseignant ou parent.',
    indexed: false,
  },
  {
    path: '/forgot-password',
    file: 'forgot-password.html',
    title: 'Mot de passe oublié | EduManage',
    description: 'Recevez par e-mail un lien pour choisir un nouveau mot de passe.',
    indexed: false,
  },
  {
    path: '/reset-password',
    file: 'reset-password.html',
    title: 'Nouveau mot de passe | EduManage',
    description: 'Choisissez un nouveau mot de passe pour votre compte EduManage.',
    indexed: false,
  },
]

export const NOT_FOUND_PAGE: PublicPage = {
  path: '*',
  file: '404.html',
  title: 'Page introuvable | EduManage',
  description: 'Cette page n’existe pas ou a été déplacée.',
  indexed: false,
}

/** Pages réservées aux personnes connectées. L'adresse la plus précise passe en premier. */
export const PRIVATE_PAGES: ReadonlyArray<readonly [path: string, title: string]> = [
  ['/choose-post', 'Choisir un espace'],
  ['/choose-school', 'Choisir une école'],
  ['/dashboard', 'Tableau de bord'],
  ['/schools', 'Écoles'],
  ['/classrooms/:id', 'Une classe'],
  ['/classrooms', 'Classes'],
  ['/timetable', 'Emploi du temps'],
  ['/attendance', 'Absences'],
  ['/roll-call', 'Appel'],
  ['/check-in', 'Pointer mon arrivée'],
  ['/my-lessons', 'Mes cours'],
  ['/my-classes', 'Mes classes'],
  ['/my-salaries', 'Mes salaires'],
  ['/students/cards', 'Cartes d’élève'],
  ['/students/:id', 'Dossier d’un élève'],
  ['/students', 'Élèves'],
  ['/teachers/:id', 'Dossier d’un enseignant'],
  ['/teachers', 'Enseignants'],
  ['/subjects', 'Matières'],
  ['/grades/entry', 'Saisie des notes'],
  ['/grades/honor-rolls', 'Tableaux d’honneur'],
  ['/grades/offline', 'Grilles hors connexion'],
  ['/grades', 'Notes'],
  ['/notices', 'Mots aux parents'],
  ['/support-requests', 'Demandes des parents'],
  ['/finance/hours/:id', 'Heures d’un enseignant'],
  ['/finance', 'Finance'],
  ['/help/:slug', 'Guide'],
  ['/help', 'Aide'],
  ['/account', 'Mon compte'],
  ['/settings/room-qr', 'Affiches des salles'],
  ['/settings/new-year/:id', 'Nouvelle année scolaire'],
  ['/settings/templates/:id', 'Modèle de document'],
  ['/settings', 'Paramètres'],
  ['/parent/timetable', 'Emploi du temps de l’enfant'],
  ['/parent/attendance', 'Absences de l’enfant'],
  ['/parent/results', 'Résultats'],
  ['/parent/support', 'Assistance'],
  ['/parent/notifications', 'Notifications'],
  ['/parent/profile', 'Mon profil'],
  ['/parent/help/:slug', 'Guide pour les parents'],
  ['/parent/help', 'Aide aux parents'],
  ['/parent', 'Mes enfants'],
]
