import type { Chapter } from '../types'
import { GRADES, MONEY } from './directionResults'

const START: Chapter = {
  title: 'Démarrer',
  guides: [
    {
      slug: 'creer-les-classes',
      title: 'Créer les classes',
      subtitle: 'Une par une, ou toutes à la fois avec un fichier Excel.',
      open: { to: '/classrooms', label: 'Ouvrir Classes' },
      steps: [
        {
          title: 'Ouvrez Classes',
          text: 'Cliquez sur « Ajouter une classe ».',
          shot: 'classes-liste',
        },
        {
          title: 'Remplissez la fiche',
          text: 'Le nom, le niveau et l’année scolaire. La capacité est facultative.',
          shot: 'classes-fiche',
        },
        {
          title: 'Plusieurs classes ? Importez-les',
          text: 'Cliquez sur « Importer (Excel) », téléchargez le modèle, remplissez-le, puis envoyez-le.',
          shot: 'classes-import',
        },
      ],
    },
    {
      slug: 'inscrire-les-eleves',
      title: 'Inscrire les élèves',
      subtitle: 'Le matricule est donné automatiquement.',
      open: { to: '/students', label: 'Ouvrir Élèves' },
      steps: [
        {
          title: 'Ouvrez Élèves',
          text: 'Cliquez sur « Ajouter un élève ».',
          shot: 'eleves-liste',
        },
        {
          title: 'Remplissez la fiche',
          text: 'Prénom, nom, date de naissance, sexe et classe.',
          shot: 'eleves-fiche',
        },
        {
          title: 'Ajoutez les parents',
          text: 'Le nom et le téléphone suffisent. « + Ajouter un tuteur » en ajoute un deuxième.',
          shot: 'eleves-tuteurs',
        },
        {
          title: 'Invitez-les',
          text: 'Avec une adresse e-mail, « Envoyer une invitation » se coche. Le parent reçoit un lien pour choisir son mot de passe.',
          shot: 'eleves-inviter',
        },
        {
          title: 'Ou invitez-les plus tard',
          text: 'Ouvrez la fiche de l’élève avec « Voir ». « Inviter » est à côté de chaque parent sans compte.',
          shot: 'eleves-inviter-fiche',
        },
        {
          title: 'Toute une école ? Importez la liste',
          text: '« Importer (Excel) » lit un fichier rempli à partir du modèle. À la fin, l’application demande s’il faut inviter les parents.',
          shot: 'eleves-import',
        },
      ],
      note: {
        title: 'Bon à savoir',
        text: 'Un parent est reconnu à son numéro de téléphone. Pour deux frères, donnez le même numéro : la fiche du parent ne sera pas créée deux fois.',
      },
    },
    {
      slug: 'ajouter-un-enseignant',
      title: 'Ajouter un enseignant',
      subtitle: 'Sa fiche, puis les classes où il enseigne.',
      open: { to: '/teachers', label: 'Ouvrir Enseignants' },
      steps: [
        {
          title: 'Ouvrez Enseignants',
          text: 'Cliquez sur « Ajouter un enseignant ».',
          shot: 'enseignants-liste',
        },
        {
          title: 'Remplissez la fiche',
          text: 'Nom, adresse e-mail et section linguistique. Le salaire mensuel est facultatif.',
          shot: 'enseignants-fiche',
        },
        {
          title: 'Cochez ses classes',
          text: 'Seules les classes de l’année active sont proposées.',
          shot: 'enseignants-classes',
        },
        {
          title: 'Envoyez l’invitation',
          text: 'Laissez la case cochée, puis « Enregistrer ». L’enseignant reçoit un lien pour choisir son mot de passe. Décochée, vous l’inviterez plus tard depuis sa fiche.',
          shot: 'enseignants-inviter',
        },
      ],
    },
    {
      slug: 'faire-l-emploi-du-temps',
      title: 'Faire l’emploi du temps',
      subtitle: 'Une semaine habituelle, puis les changements du moment.',
      open: { to: '/timetable', label: 'Ouvrir Emploi du temps' },
      steps: [
        {
          title: 'Réglez les horaires et les salles',
          text: 'Cliquez sur « Régler les horaires et les salles ». À faire une seule fois.',
          shot: 'emploi-reglages',
        },
        {
          title: 'Choisissez une classe',
          text: 'La vue « Par classe » montre sa semaine.',
          shot: 'emploi-classe',
        },
        {
          title: 'Remplissez les cases vides',
          text: 'Cliquez sur une case, choisissez la matière, puis « Ajouter ». L’enseignant proposé est celui de la matière.',
          shot: 'emploi-case',
        },
        {
          title: 'Un changement cette semaine ?',
          text: 'Passez en « Semaine précise » : le changement ne touche pas les autres semaines.',
          shot: 'emploi-semaine',
        },
      ],
    },
  ],
}

const DAILY: Chapter = {
  title: 'Chaque jour',
  guides: [
    {
      slug: 'suivre-les-absences',
      title: 'Suivre les absences',
      subtitle: 'Les enseignants font l’appel, vous suivez ici.',
      open: { to: '/attendance', label: 'Ouvrir Absences' },
      steps: [
        {
          title: 'Regardez les absents du jour',
          text: 'Le filtre « À justifier » ne garde que les absences sans motif accepté.',
          shot: 'absences-jour',
        },
        {
          title: 'Répondez aux motifs des parents',
          text: 'Dans « Motifs des parents », acceptez ou refusez chaque motif.',
          shot: 'absences-motifs',
        },
        {
          title: 'Vérifiez que les appels sont faits',
          text: '« Appels du jour » montre les classes où l’appel manque encore.',
          shot: 'absences-appels',
        },
      ],
    },
    {
      slug: 'ecrire-aux-parents',
      title: 'Écrire aux parents',
      subtitle: 'Un mot pour toute l’école ou pour une seule classe.',
      open: { to: '/notices', label: 'Ouvrir Mots aux parents' },
      steps: [
        {
          title: 'Ouvrez Mots aux parents',
          text: 'Cliquez sur « Écrire un mot ».',
          shot: 'mots-liste',
        },
        {
          title: 'Écrivez, puis publiez',
          text: '300 caractères au plus. Choisissez la classe, puis cliquez sur « Publier ».',
          shot: 'mots-ecrire',
        },
        {
          title: 'Relisez les mots des enseignants',
          text: 'Un mot écrit par un enseignant attend votre accord dans « À valider ».',
          shot: 'mots-valider',
        },
      ],
    },
    {
      slug: 'repondre-a-un-parent',
      title: 'Répondre à un parent',
      subtitle: 'Une demande se ferme quand l’école et le parent sont d’accord.',
      open: { to: '/support-requests', label: 'Ouvrir Demandes des parents' },
      steps: [
        {
          title: 'Ouvrez une demande à traiter',
          text: 'Les demandes qui attendent l’école sont dans « À traiter ».',
          shot: 'demandes-liste',
        },
        {
          title: 'Écrivez votre réponse',
          text: 'Le parent la lira dans Assistance et pourra répondre.',
          shot: 'demandes-reponse',
        },
        {
          title: 'C’est réglé ? Cochez la case, puis envoyez',
          text: 'Laissez-la vide si vous attendez une réponse. Le parent confirme de son côté.',
          shot: 'demandes-regle',
        },
      ],
    },
  ],
}

export const DIRECTION_GUIDES: Chapter[] = [START, DAILY, GRADES, MONEY]
