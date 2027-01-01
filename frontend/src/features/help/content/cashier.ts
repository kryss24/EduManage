import type { Chapter } from '../types'
import { PAY_SALARY } from './shared'

export const CASHIER_GUIDES: Chapter[] = [
  {
    title: 'La pension',
    guides: [
      {
        slug: 'encaisser-une-tranche',
        title: 'Encaisser une tranche',
        subtitle: 'En une ou plusieurs fois.',
        open: { to: '/finance?tab=pensions', label: 'Ouvrir Pensions' },
        steps: [
          {
            title: 'Cherchez l’élève',
            text: 'Dans Finance, onglet « Pensions & Encaissements », cliquez sur son nom.',
            shot: 'encaisser-eleve',
          },
          {
            title: 'Cliquez sur « Enregistrer un paiement »',
            text: 'Le bouton est en haut de sa fiche.',
            shot: 'encaisser-bouton',
          },
          {
            title: 'Entrez le montant reçu',
            text: 'Il peut être plus petit que la tranche : le reste à payer est calculé.',
            shot: 'encaisser-montant',
          },
          {
            title: 'Donnez le reçu',
            text: 'Cliquez sur « Voir / Imprimer le reçu ».',
            shot: 'encaisser-recu',
          },
        ],
        note: {
          title: 'Une erreur ?',
          text: 'Seule la direction peut annuler un paiement. C’est aussi elle qui encaisse pour votre propre enfant.',
        },
      },
      {
        slug: 'imprimer-un-recu',
        title: 'Imprimer un reçu',
        subtitle: 'Même des mois après le paiement.',
        open: { to: '/finance', label: 'Ouvrir Finance' },
        steps: [
          {
            title: 'Retrouvez le paiement',
            text: 'Dans Finance, cliquez sur le reçu en face du paiement.',
            shot: 'recu-ligne',
          },
          {
            title: 'Cliquez sur « Imprimer le reçu »',
            text: '« Télécharger le PDF » le garde sur l’ordinateur.',
            shot: 'recu-imprimer',
          },
        ],
      },
      {
        slug: 'trouver-les-impayes',
        title: 'Trouver les impayés',
        subtitle: 'La liste à jour, par classe.',
        open: { to: '/finance?tab=reports', label: 'Ouvrir les rapports' },
        steps: [
          {
            title: 'Ouvrez Finance, onglet « Rapports financiers »',
            text: 'La « Liste des impayés » montre ce que doit chaque élève.',
            shot: 'impayes-liste',
          },
          {
            title: 'Gardez les retards seulement',
            text: 'Cochez « En retard uniquement ». « Exporter en CSV » donne un fichier pour Excel.',
            shot: 'impayes-retard',
          },
        ],
      },
    ],
  },
  { title: 'Les salaires', guides: [PAY_SALARY] },
]
