import { Link } from 'react-router-dom'
import { LegalDocument, type LegalSection } from './LegalDocument'
import { PublisherCard, PublisherEmail, PublisherValue } from './PublisherText'
import { usePublisherQuery } from './publisher'

function PublisherSheet() {
  return <PublisherCard values={usePublisherQuery().data} />
}

const SECTIONS: LegalSection[] = [
  { title: 'Qui édite ce site', content: <PublisherSheet /> },
  {
    title: 'Hébergement',
    content: (
      <p>
        Le site et ses données sont hébergés par <PublisherValue field="host" />.
      </p>
    ),
  },
  {
    title: 'Contenu du site',
    content: (
      <p>
        Le nom, le logo, les textes et les écrans d’EduManage ne peuvent pas être repris sans accord
        écrit. Les informations saisies par une école restent les siennes.
      </p>
    ),
  },
  {
    title: 'Données personnelles',
    content: (
      <p>
        Voir la{' '}
        <Link to="/confidentialite" className="text-[var(--color-primary)] underline">
          politique de confidentialité
        </Link>{' '}
        et la page sur les{' '}
        <Link to="/cookies" className="text-[var(--color-primary)] underline">
          cookies
        </Link>
        .
      </p>
    ),
  },
  {
    title: 'Signaler un problème',
    content: (
      <p>
        Une erreur ou un contenu qui ne devrait pas être là ? Écrivez-nous : <PublisherEmail />.
      </p>
    ),
  },
]

export function LegalNoticePage() {
  return (
    <LegalDocument
      title="Mentions légales"
      brief={[
        'Qui édite EduManage.',
        'Où le site est hébergé.',
        'À qui appartient le contenu.',
        'Comment nous écrire.',
      ]}
      sections={SECTIONS}
    />
  )
}
