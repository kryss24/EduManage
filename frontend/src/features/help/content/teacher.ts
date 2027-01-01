import type { Chapter } from '../types'

const LESSONS = { to: '/my-lessons', label: 'Ouvrir Mes cours' }

export const TEACHER_GUIDES: Chapter[] = [
  {
    title: 'En classe',
    guides: [
      {
        slug: 'faire-l-appel',
        title: 'Faire l’appel',
        subtitle: 'Fonctionne aussi sans réseau.',
        open: LESSONS,
        steps: [
          {
            title: 'Ouvrez Mes cours',
            text: 'Touchez « Faire l’appel » sur le cours du moment.',
            shot: 'appel-cours',
          },
          {
            title: 'Marquez les absents et les retards',
            text: 'Tous les élèves sont présents au départ.',
            shot: 'appel-marquer',
          },
          {
            title: 'Touchez « Terminer l’appel »',
            text: 'Les parents des absents sont prévenus, si l’école a activé ces messages.',
            shot: 'appel-terminer',
          },
        ],
        note: {
          title: 'Sans réseau',
          text: 'L’appel est gardé sur le téléphone et envoyé au retour du réseau.',
        },
      },
      {
        slug: 'scanner-les-cartes',
        title: 'Scanner les cartes d’élève',
        subtitle: 'Pour faire l’appel plus vite.',
        open: LESSONS,
        steps: [
          {
            title: 'Ouvrez l’appel',
            text: 'Touchez « Scanner les cartes », puis acceptez la caméra.',
            shot: 'cartes-bouton',
          },
          {
            title: 'Passez les cartes une par une',
            text: 'Relisez ensuite la liste : un élève sans carte se marque à la main.',
          },
        ],
      },
      {
        slug: 'pointer-mon-arrivee',
        title: 'Pointer mon arrivée',
        subtitle: 'Avec le code QR affiché dans la salle.',
        open: LESSONS,
        steps: [
          {
            title: 'Ouvrez Mes cours',
            text: 'Touchez « Pointer mon arrivée », un peu avant le cours.',
            shot: 'pointer-bouton',
          },
          {
            title: 'Scannez le code de la salle',
            text: 'Acceptez la caméra, puis visez l’affiche. Votre heure d’arrivée s’affiche.',
          },
        ],
        note: {
          title: 'L’affiche manque ou la caméra ne marche pas ?',
          text: 'Prévenez la direction : elle peut noter votre arrivée.',
        },
      },
    ],
  },
  {
    title: 'Les notes',
    guides: [
      {
        slug: 'saisir-les-notes',
        title: 'Saisir les notes',
        subtitle: 'Une grille par matière et par classe.',
        open: { to: '/grades', label: 'Ouvrir Notes' },
        steps: [
          {
            title: 'Ouvrez Notes',
            text: 'Touchez « Saisir les notes » en face de la matière.',
            shot: 'saisie-matiere',
          },
          {
            title: 'Entrez les notes',
            text: 'Une case vide reste une note manquante.',
            shot: 'saisie-grille',
          },
          {
            title: 'Touchez « Enregistrer »',
            text: 'Vous pouvez revenir compléter la grille plus tard.',
            shot: 'saisie-enregistrer',
          },
        ],
      },
      {
        slug: 'saisir-sans-reseau',
        title: 'Saisir les notes sans réseau',
        subtitle: 'À préparer quand vous avez encore du réseau.',
        open: { to: '/grades', label: 'Ouvrir Notes' },
        steps: [
          {
            title: 'Ouvrez la grille, avec du réseau',
            text: 'Touchez « Préparer hors connexion ».',
            shot: 'horsligne-preparer',
          },
          {
            title: 'Touchez « Garder cette grille »',
            text: 'Elle reste sur ce téléphone.',
            shot: 'horsligne-garder',
          },
          {
            title: 'Saisissez les notes sans réseau',
            text: 'Elles partent au retour du réseau. Retrouvez-en dans les 24 heures, sans vous déconnecter : après, elles sont effacées.',
          },
        ],
      },
      {
        slug: 'envoyer-les-notes',
        title: 'Envoyer les notes à la direction',
        subtitle: 'Quand toutes les notes de la classe sont là.',
        open: { to: '/grades', label: 'Ouvrir Notes' },
        steps: [
          {
            title: 'Ouvrez Notes',
            text: 'Chaque classe montre les matières déjà remplies.',
            shot: 'envoi-classe',
          },
          {
            title: 'Touchez « Soumettre pour validation »',
            text: 'Si la direction renvoie la classe, son commentaire s’affiche ici.',
            shot: 'envoi-soumettre',
          },
        ],
      },
    ],
  },
  {
    title: 'Parents et salaires',
    guides: [
      {
        slug: 'ecrire-aux-parents',
        title: 'Écrire aux parents',
        subtitle: 'La direction relit votre mot avant les parents.',
        open: { to: '/notices', label: 'Ouvrir Mots aux parents' },
        steps: [
          {
            title: 'Ouvrez Mots aux parents',
            text: 'Touchez « Écrire un mot ».',
            shot: 'mot-liste',
          },
          {
            title: 'Écrivez, puis envoyez',
            text: 'Choisissez la classe et touchez « Envoyer à la direction ».',
            shot: 'mot-ecrire',
          },
        ],
      },
      {
        slug: 'lire-mes-salaires',
        title: 'Lire mes salaires',
        subtitle: 'Vous seul et la gestion de l’école les voyez.',
        open: { to: '/my-salaries', label: 'Ouvrir Mes salaires' },
        steps: [
          {
            title: 'Ouvrez Mes salaires',
            text: 'Chaque versement est noté avec son mois et son montant.',
            shot: 'salaire-liste',
          },
        ],
      },
    ],
  },
]
