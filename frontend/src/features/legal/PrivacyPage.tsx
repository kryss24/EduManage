import { Link } from 'react-router-dom'
import { LegalDocument, LegalTable, type LegalSection } from './LegalDocument'
import { PublisherEmail, PublisherValue } from './PublisherText'

const DATA = [
  [
    'Élève',
    'nom, date de naissance, sexe, matricule, photo, classe, notes, absences et heure de passage de la carte',
    'Suivi scolaire et édition des bulletins',
  ],
  [
    'Absence d’un élève',
    'motif et, si le parent ou l’école en ajoute une, photo d’un justificatif comme un certificat médical',
    'Décider si l’absence est justifiée',
  ],
  [
    'Parent ou tuteur',
    'nom, téléphone, e-mail, paiements, demandes à l’école, et type des appareils où il a activé les alertes',
    'Communication avec l’école et reçus de pension',
  ],
  [
    'Enseignant',
    'nom, téléphone, e-mail, classes, contrat, salaire, heures d’arrivée, heures de cours et type de téléphone si l’école utilise le pointage',
    'Gestion des classes, suivi des présences et des salaires',
  ],
  [
    'Compte',
    'nom, e-mail, mot de passe chiffré, adresse IP des actions importantes',
    'Sécurité de la connexion et traçabilité',
  ],
]

const KEPT = [
  [
    'Dossier de l’élève, notes et paiements',
    'Tant que l’école en a besoin. Elle décide de leur suppression',
  ],
  ['Motifs d’absence et photos de justificatifs', 'Aussi longtemps que le dossier de l’élève'],
  ['Notifications aux parents', '180 jours'],
  ['Appareils alertés d’un parent', 'Jusqu’à ce qu’il les retire ou se déconnecte'],
  ['Sauvegardes chiffrées', '30 jours'],
  ['Notes saisies sans réseau, sur l’appareil de l’enseignant', '24 heures'],
  [
    'Noms, photos et codes de carte des élèves, sur le téléphone de leur enseignant',
    '7 jours, ou jusqu’à sa déconnexion',
  ],
  [
    'Appels et arrivées pas encore envoyés, sur le téléphone de l’enseignant',
    'Jusqu’à l’envoi, ou jusqu’à sa déconnexion',
  ],
]

const SECTIONS: LegalSection[] = [
  {
    title: 'Qui est responsable',
    content: (
      <>
        <p>
          L’école de votre enfant décide quelles informations sont enregistrées et à quoi elles
          servent. EduManage, édité par <PublisherValue field="name" />, fournit l’outil et garde
          ces informations pour elle.
        </p>
        <p>
          EduManage est directement responsable de la sécurité du service et des comptes qui
          permettent de s’y connecter.
        </p>
      </>
    ),
  },
  {
    title: 'Les données utilisées',
    content: (
      <>
        <p>Seules les informations nécessaires à la vie de l’école sont enregistrées :</p>
        <LegalTable
          label="Les données utilisées"
          head={['Qui', 'Informations', 'Pourquoi']}
          rows={DATA}
        />
      </>
    ),
  },
  {
    title: 'Pourquoi',
    content: (
      <>
        <p>
          Ces informations servent à faire fonctionner l’école : inscrire les élèves, enregistrer
          les notes, préparer les bulletins, informer les parents et suivre les paiements. Elles ne
          sont ni vendues, ni utilisées pour de la publicité.
        </p>
        <p>
          EduManage compte aussi les actions faites dans chaque école, pour améliorer l’application
          et aider les écoles en difficulté. Ces statistiques n’affichent aucun nom de personne.
        </p>
      </>
    ),
  },
  {
    title: 'Qui peut les voir',
    content: (
      <>
        <p>
          Chaque école a son espace, séparé de celui des autres. La direction voit les informations
          de son école, un enseignant celles de ses classes, la caisse celles des paiements, et un
          parent celles de ses propres enfants.
        </p>
        <p>
          L’équipe EduManage peut y accéder pour aider une école ou réparer un problème. Nos
          hébergeurs gardent les données et leurs sauvegardes, et un service d’envoi achemine les
          e-mails.
        </p>
        <p>
          Si un parent active les alertes, elles passent par le service de son navigateur (Google,
          Apple, Mozilla ou Microsoft). Ce service sait qu’un message part, sans pouvoir le lire.
        </p>
      </>
    ),
  },
  {
    title: 'Combien de temps',
    content: <LegalTable label="Combien de temps" head={['Informations', 'Durée']} rows={KEPT} />,
  },
  {
    title: 'Les données des enfants',
    content: (
      <>
        <p>
          Les élèves n’ont pas de compte. Leurs informations sont saisies par l’école et visibles
          par leurs parents. Elles ne servent à aucune publicité ni à aucun profilage.
        </p>
        <p>
          La photo sert au dossier de l’élève, à son bulletin et à sa carte d’élève, si l’école en
          fait. Elle n’est jamais publique. Le parent l’autorise ou la refuse pour chacun de ses
          enfants, et peut changer d’avis dans son profil. S’il refuse, la photo de cet enfant est
          supprimée de l’application.
        </p>
        <p>
          Le motif d’une absence ou son justificatif peut parler de la santé de l’enfant. Joindre
          une photo est facultatif. Dans l’école, seule la direction peut l’ouvrir : ni les
          enseignants ni la caisse ne la voient.
        </p>
      </>
    ),
  },
  {
    title: 'Vos droits',
    content: (
      <>
        <p>
          Vous pouvez demander à voir vos informations et celles de vos enfants, à les faire
          corriger ou supprimer, à en recevoir une copie, à vous opposer à leur utilisation, et
          retirer un accord déjà donné.
        </p>
        <p>
          Adressez-vous d’abord à votre école : c’est elle qui tient le dossier. Certaines
          informations, comme les reçus, peuvent devoir être conservées.
        </p>
      </>
    ),
  },
  {
    title: 'Nous écrire',
    content: (
      <p>
        Pour une question sur EduManage ou sur la protection de vos données : <PublisherEmail />.
        L’adresse complète est dans les{' '}
        <Link to="/mentions-legales" className="text-[var(--color-primary)] underline">
          mentions légales
        </Link>
        .
      </p>
    ),
  },
]

export function PrivacyPage() {
  return (
    <LegalDocument
      title="Politique de confidentialité"
      brief={[
        'Nous ne vendons aucune donnée.',
        'Aucune publicité, aucun suivi publicitaire.',
        'Chaque école ne voit que ses propres données.',
        'Vous pouvez demander à voir ou corriger vos informations.',
      ]}
      note="Votre école est responsable des données de ses élèves. EduManage les garde pour elle."
      sections={SECTIONS}
    />
  )
}
