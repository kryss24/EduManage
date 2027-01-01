import type { Chapter } from '../types'

const PROFILE = { to: '/parent/profile', label: 'Ouvrir mon profil' }
const HOME = { to: '/parent', label: 'Ouvrir l’accueil' }

export const PARENT_GUIDES: Chapter[] = [
  {
    title: 'La scolarité',
    guides: [
      {
        slug: 'lire-les-resultats',
        title: 'Lire les résultats de mon enfant',
        subtitle: 'Dès que l’école les publie.',
        open: { to: '/parent/results', label: 'Ouvrir Résultats' },
        steps: [
          {
            title: 'Touchez Résultats',
            text: 'Le bouton est en bas de l’écran.',
            shot: 'parent-resultats',
          },
          {
            title: 'Choisissez l’enfant et la séquence',
            text: 'Vous voyez ses notes, sa moyenne et son évolution.',
            shot: 'parent-notes',
          },
        ],
        note: {
          title: 'Et le bulletin ?',
          text: 'Le bulletin officiel est remis par l’école.',
        },
      },
      {
        slug: 'voir-l-emploi-du-temps',
        title: 'Voir l’emploi du temps',
        subtitle: 'Avec les changements de la semaine.',
        open: { to: '/parent/timetable', label: 'Ouvrir l’emploi du temps' },
        steps: [
          {
            title: 'Sur l’accueil, touchez « Voir l’emploi du temps »',
            text: 'Le bouton est sous le nom de l’enfant.',
            shot: 'parent-emploi-lien',
          },
          {
            title: 'Changez de jour ou de semaine',
            text: 'Un cours déplacé ou annulé est signalé.',
            shot: 'parent-emploi',
          },
        ],
      },
      {
        slug: 'justifier-une-absence',
        title: 'Justifier une absence',
        subtitle: 'Quand l’école a noté votre enfant absent.',
        open: { to: '/parent/attendance', label: 'Ouvrir les absences' },
        steps: [
          {
            title: 'Sur l’accueil, touchez « Voir les absences »',
            text: 'Chaque absence notée par l’école y est.',
            shot: 'parent-absences-lien',
          },
          {
            title: 'Touchez « Donner un motif »',
            text: 'En face de l’absence à justifier.',
            shot: 'parent-motif-lien',
          },
          {
            title: 'Écrivez le motif, puis envoyez',
            text: 'Vous pouvez joindre une photo. L’école accepte ou refuse le motif.',
            shot: 'parent-motif',
          },
        ],
        note: {
          title: 'Votre enfant sera absent demain ?',
          text: 'Prévenez l’école depuis Assistance.',
        },
      },
    ],
  },
  {
    title: 'La pension',
    guides: [
      {
        slug: 'voir-le-reste-a-payer',
        title: 'Voir ce qu’il reste à payer',
        subtitle: 'Pour chaque enfant, tranche par tranche.',
        open: HOME,
        steps: [
          {
            title: 'Ouvrez l’accueil',
            text: 'Choisissez l’enfant. Le reste à payer est dans « Pension ».',
            shot: 'parent-pension',
          },
        ],
        note: {
          title: 'Bon à savoir',
          text: 'Le paiement se fait à l’école, en une ou plusieurs fois.',
        },
      },
      {
        slug: 'telecharger-un-recu',
        title: 'Télécharger un reçu',
        subtitle: 'Chaque paiement a son reçu.',
        open: HOME,
        steps: [
          {
            title: 'Touchez « Voir les reçus de paiement »',
            text: 'Sur l’accueil, sous la pension.',
            shot: 'parent-recus',
          },
          {
            title: 'Touchez « Télécharger (PDF) »',
            text: 'En face du paiement. Le fichier est gardé sur votre téléphone.',
            shot: 'parent-recu',
          },
        ],
      },
    ],
  },
  {
    title: 'Mon compte',
    guides: [
      {
        slug: 'ecrire-a-l-ecole',
        title: 'Écrire à l’école',
        subtitle: 'La discussion reste ouverte jusqu’à ce que ce soit réglé.',
        open: { to: '/parent/support', label: 'Ouvrir Assistance' },
        steps: [
          {
            title: 'Touchez Assistance',
            text: 'Le bouton est en bas de l’écran.',
            shot: 'parent-assistance',
          },
          {
            title: 'Écrivez votre message',
            text: 'Choisissez l’école et l’enfant, puis « Envoyer la demande ».',
            shot: 'parent-demande',
          },
          {
            title: 'Dites quand c’est réglé',
            text: 'La réponse de l’école arrive au même endroit.',
          },
        ],
      },
      {
        slug: 'recevoir-les-alertes',
        title: 'Recevoir les alertes sur mon téléphone',
        subtitle: 'Un message quand votre enfant est noté absent ou en retard.',
        open: PROFILE,
        steps: [
          {
            title: 'Ouvrez Profil',
            text: 'Touchez « Activer les alertes ».',
            shot: 'parent-alertes',
          },
          {
            title: 'Acceptez les notifications',
            text: 'Le téléphone vous demande votre accord.',
          },
        ],
        note: {
          title: 'Sur iPhone',
          text: 'Installez d’abord l’application. Les alertes s’arrêtent quand vous vous déconnectez.',
        },
      },
      {
        slug: 'installer-l-application',
        title: 'Installer l’application',
        subtitle: 'Une icône sur l’écran d’accueil, sans passer par un magasin.',
        open: PROFILE,
        steps: [
          {
            title: 'Ouvrez Profil',
            text: 'Touchez « Installer l’application », tout en bas.',
            shot: 'parent-installer',
          },
          {
            title: 'Sur Android, avec Chrome',
            text: 'Menu ⋮ en haut à droite, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
          },
          {
            title: 'Sur iPhone, avec Safari',
            text: 'Bouton Partager, puis « Sur l’écran d’accueil » et « Ajouter ».',
          },
        ],
      },
      {
        slug: 'changer-mon-mot-de-passe',
        title: 'Changer mon mot de passe',
        subtitle: 'Vous vous reconnectez ensuite avec le nouveau.',
        open: PROFILE,
        steps: [
          {
            title: 'Ouvrez Profil',
            text: 'Touchez « Changer le mot de passe ».',
            shot: 'parent-motdepasse-lien',
          },
          {
            title: 'Entrez l’ancien, puis le nouveau',
            text: '12 caractères au minimum.',
            shot: 'parent-motdepasse',
          },
        ],
      },
    ],
  },
]
