import { LegalDocument, LegalTable, type LegalSection } from './LegalDocument'

const SECTIONS: LegalSection[] = [
  {
    title: 'Les cookies',
    content: (
      <>
        <p>
          Un cookie est un petit fichier gardé par votre navigateur. EduManage en utilise trois,
          et aucun ne vient d’un autre site.
        </p>
        <LegalTable
          label="Les cookies"
          head={['Nom', 'À quoi il sert', 'Durée']}
          rows={[
            [
              'Cookie de connexion',
              'Vous garder connecté',
              'Jusqu’à la déconnexion, ou 8 heures sans utiliser EduManage',
            ],
            [
              'Téléphone de pointage',
              'Reconnaître le téléphone d’un enseignant qui pointe son arrivée',
              '400 jours, ou jusqu’à ce que la direction délie le téléphone',
            ],
            ['Choix du bandeau', 'Ne plus afficher le message sur les cookies', '6 mois'],
          ]}
        />
      </>
    ),
  },
  {
    title: 'Ce qui reste sur votre appareil',
    content: (
      <>
        <p>D’autres informations sont gardées par le navigateur, sans être des cookies :</p>
        <LegalTable
          label="Ce qui reste sur votre appareil"
          head={['Nom', 'À quoi il sert', 'Durée']}
          rows={[
            ['Notes hors connexion', 'Garder les notes d’un enseignant sans réseau', '24 heures'],
            [
              'Classes de l’enseignant',
              'Faire l’appel sans réseau : noms, photos et codes de carte de ses élèves',
              '7 jours, ou jusqu’à la déconnexion',
            ],
            [
              'Appels et arrivées à envoyer',
              'Les transmettre à l’école au retour du réseau',
              'Jusqu’à l’envoi, ou jusqu’à la déconnexion',
            ],
            [
              'Dernier espace ouvert',
              'Rouvrir la même école à la prochaine connexion',
              'Jusqu’à ce que vous l’effaciez',
            ],
            [
              'Adresse d’envoi des alertes',
              'Prévenir un parent sur cet appareil, s’il l’a demandé',
              'Jusqu’à ce qu’il les désactive ou se déconnecte',
            ],
            [
              'Fichiers de l’application',
              'Ouvrir EduManage plus vite, même sans réseau',
              'Jusqu’à ce que vous les effaciez',
            ],
          ]}
        />
      </>
    ),
  },
  {
    title: 'Pourquoi nous ne demandons pas votre accord',
    content: (
      <p>
        Ces éléments sont indispensables au fonctionnement d’EduManage. Il n’y a ni publicité, ni
        mesure d’audience, ni partage avec un autre site. Si cela changeait, nous vous demanderions
        votre accord avant.
      </p>
    ),
  },
  {
    title: 'Les effacer',
    content: (
      <p>
        Vous pouvez tout effacer dans les réglages de votre navigateur, à la rubrique des données de
        sites. Vous devrez alors vous reconnecter, et ce qui a été saisi sans réseau et pas
        encore envoyé sera perdu.
      </p>
    ),
  },
]

export function CookiesPage() {
  return (
    <LegalDocument
      title="Cookies"
      brief={[
        'Un seul cookie sert à vous garder connecté.',
        'Un autre sert au pointage des enseignants.',
        'Aucune publicité.',
        'Aucune mesure d’audience.',
        'Aucun partage avec un autre site.',
      ]}
      sections={SECTIONS}
    />
  )
}
