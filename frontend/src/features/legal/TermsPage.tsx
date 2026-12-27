import { Link } from 'react-router-dom'
import { LegalDocument, type LegalSection } from './LegalDocument'
import { PublisherEmail, PublisherValue, ToComplete } from './PublisherText'

const SECTIONS: LegalSection[] = [
  {
    title: 'Ce qu’est EduManage',
    content: (
      <p>
        EduManage aide les écoles primaires à gérer leurs élèves, leurs notes, leurs bulletins, leurs
        paiements et leurs échanges avec les parents. Le service est édité par{' '}
        <PublisherValue field="name" />.
      </p>
    ),
  },
  {
    title: 'Votre compte',
    content: (
      <>
        <p>
          Votre compte est ouvert par votre école ou par EduManage. Il est personnel : une personne,
          une adresse e-mail, un mot de passe. Ne le prêtez pas.
        </p>
        <p>
          Si vous pensez que quelqu’un d’autre l’utilise, changez votre mot de passe et prévenez
          votre école.
        </p>
      </>
    ),
  },
  {
    title: 'Ce que fait l’école',
    content: (
      <p>
        L’école choisit qui a accès à son espace. Elle est responsable de l’exactitude des
        informations qu’elle saisit, de leur mise à jour et de l’information des familles.
      </p>
    ),
  },
  {
    title: 'Ce qui est interdit',
    content: (
      <p>
        Il est interdit de chercher à voir les informations d’une autre personne ou d’une autre
        école, de diffuser celles d’un élève, d’envoyer des messages injurieux ou trompeurs, et de
        perturber le service.
      </p>
    ),
  },
  {
    title: 'Paiements et bulletins',
    content: (
      <>
        <p>
          EduManage enregistre les paiements reçus par l’école, mais n’encaisse pas d’argent. Une
          erreur sur un paiement se règle avec l’école.
        </p>
        <p>
          Les parents consultent les résultats une fois publiés par l’école. Le bulletin officiel est
          celui que l’école remet.
        </p>
      </>
    ),
  },
  {
    title: 'Disponibilité du service',
    content: (
      <p>
        Nous faisons de notre mieux pour qu’EduManage reste disponible, mais une coupure peut arriver,
        par exemple pour une mise à jour. Les données sont sauvegardées chaque jour.
      </p>
    ),
  },
  {
    title: 'Fermeture d’un accès',
    content: (
      <p>
        L’école peut fermer l’accès qu’elle a donné. EduManage peut suspendre un compte qui ne
        respecte pas ces conditions ou qui met le service en danger.
      </p>
    ),
  },
  {
    title: 'Vos informations',
    content: (
      <p>
        Leur utilisation est expliquée dans la{' '}
        <Link to="/confidentialite" className="text-[var(--color-primary)] underline">
          politique de confidentialité
        </Link>
        .
      </p>
    ),
  },
  {
    title: 'Changement de ces conditions',
    content: (
      <p>
        Si ces conditions changent de façon importante, les parents devront les lire et les accepter
        de nouveau à leur prochaine connexion.
      </p>
    ),
  },
  {
    title: 'Loi applicable et contact',
    content: (
      <>
        <p>
          Loi applicable et tribunal compétent : <ToComplete />.
        </p>
        <p>
          Pour toute question : <PublisherEmail />.
        </p>
      </>
    ),
  },
]

export function TermsPage() {
  return (
    <LegalDocument
      title="Conditions d’utilisation"
      brief={[
        'Votre compte est personnel.',
        'L’école est responsable de ce qu’elle saisit.',
        'EduManage n’encaisse pas d’argent.',
        'Les informations d’un élève ne se diffusent pas.',
      ]}
      sections={SECTIONS}
    />
  )
}
