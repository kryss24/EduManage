import type { Chapter } from '../types'
import { PAY_SALARY } from './shared'

export const GRADES: Chapter = {
  title: 'Notes et bulletins',
  guides: [
    {
      slug: 'valider-et-publier-les-notes',
      title: 'Valider et publier les notes',
      subtitle: 'Une fois publiées, les notes ne changent plus.',
      open: { to: '/grades?tab=validation', label: 'Ouvrir les notes' },
      steps: [
        {
          title: 'Ouvrez Notes, onglet « Validation & Publication »',
          text: 'Les classes envoyées par les enseignants y attendent.',
          shot: 'notes-validation',
        },
        {
          title: 'Relisez la classe, puis validez',
          text: 'Une erreur ? « Renvoyer avec commentaire » rend la classe à l’enseignant.',
          shot: 'notes-valider',
        },
        {
          title: 'Publiez les résultats',
          text: 'Cochez la confirmation, puis « Publier définitivement ». Les parents voient les résultats aussitôt.',
          shot: 'notes-publier',
        },
      ],
      note: {
        title: 'Bon à savoir',
        text: 'Changer le barème plus tard ne modifie pas une séquence déjà publiée.',
      },
    },
    {
      slug: 'imprimer-les-bulletins',
      title: 'Imprimer les bulletins',
      subtitle: 'Tous ceux d’une classe en une fois, ou un seul.',
      open: { to: '/classrooms', label: 'Ouvrir Classes' },
      steps: [
        {
          title: 'Ouvrez la classe, puis son classement',
          text: 'Choisissez la séquence en haut à droite du classement.',
          shot: 'bulletins-classement',
        },
        {
          title: 'Cliquez sur « Exporter les bulletins (PDF) »',
          text: 'Attendez la fin, puis « Télécharger l’archive » : elle contient un PDF par élève.',
          shot: 'bulletins-archive',
        },
        {
          title: 'Un seul bulletin ?',
          text: 'Cliquez sur « Bulletin PDF » sur la ligne de l’élève.',
          shot: 'bulletins-un',
        },
      ],
      note: {
        title: 'Bon à savoir',
        text: 'Les parents lisent les résultats dans l’application, mais ne peuvent pas télécharger le bulletin.',
      },
    },
    {
      slug: 'remettre-les-tableaux-d-honneur',
      title: 'Remettre les tableaux d’honneur',
      subtitle: 'L’application propose les élèves, vous décidez.',
      open: { to: '/grades/honor-rolls', label: 'Ouvrir Tableaux d’honneur' },
      steps: [
        {
          title: 'Choisissez la période et la classe',
          text: 'Les élèves qui remplissent les conditions s’affichent.',
          shot: 'honneur-choix',
        },
        {
          title: 'Retirez un élève si besoin',
          text: '« Régler les conditions » change la moyenne demandée, pour l’école ou pour une classe.',
          shot: 'honneur-retirer',
        },
        {
          title: 'Imprimez',
          text: 'Un seul bouton imprime tous les tableaux de la liste.',
          shot: 'honneur-imprimer',
        },
      ],
    },
  ],
}

export const MONEY: Chapter = {
  title: 'Argent et fin d’année',
  guides: [
    {
      slug: 'fixer-la-pension',
      title: 'Fixer la pension',
      subtitle: 'Un montant par classe, partagé en tranches.',
      open: { to: '/finance?tab=config', label: 'Ouvrir les tranches' },
      steps: [
        {
          title: 'Ouvrez Finance, onglet « Configuration des tranches »',
          text: 'Choisissez la classe.',
          shot: 'pension-onglet',
        },
        {
          title: 'Entrez le montant et les tranches',
          text: '« Répartir équitablement » partage le total. Chaque tranche a sa date limite.',
          shot: 'pension-tranches',
        },
        {
          title: 'Enregistrez, puis copiez',
          text: '« Copier vers d’autres classes » évite de tout retaper.',
          shot: 'pension-copier',
        },
      ],
      note: {
        title: 'Bon à savoir',
        text: 'Un parent peut payer une tranche en plusieurs fois.',
      },
    },
    PAY_SALARY,
    {
      slug: 'annuler-un-paiement',
      title: 'Annuler un paiement',
      subtitle: 'Réservé à la direction. Le paiement reste visible, marqué « Annulé ».',
      open: { to: '/finance', label: 'Ouvrir Finance' },
      steps: [
        {
          title: 'Retrouvez le paiement',
          text: 'Dans Finance, cliquez sur « Annuler » sur sa ligne.',
          shot: 'annuler-ligne',
        },
        {
          title: 'Écrivez le motif',
          text: 'Cliquez sur « Confirmer l’annulation ». Elle est définitive, et le parent est prévenu.',
          shot: 'annuler-motif',
        },
      ],
    },
    {
      slug: 'preparer-la-nouvelle-annee',
      title: 'Préparer la nouvelle année',
      subtitle: 'L’application pose les questions, vos réponses sont gardées.',
      open: { to: '/settings?tab=general', label: 'Ouvrir Paramètres' },
      steps: [
        {
          title: 'Ouvrez Paramètres',
          text: 'Cliquez sur « Nouvelle année scolaire ».',
          shot: 'annee-bouton',
        },
        {
          title: 'Répondez aux questions',
          text: 'Dates, classes, enseignants, pensions, élèves. Tout est rempli d’après cette année.',
          shot: 'annee-questions',
        },
        {
          title: 'Arrêtez-vous quand vous voulez',
          text: '« Enregistrer et quitter » garde vos réponses. « Reprendre » vous ramène au même endroit.',
          shot: 'annee-quitter',
        },
        {
          title: 'Relisez, puis créez l’année',
          text: 'La dernière étape résume vos choix. « Modifier » revient sur une réponse.',
          shot: 'annee-creer',
        },
      ],
    },
  ],
}
