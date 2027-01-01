import type { Guide } from '../types'

export const PAY_SALARY: Guide = {
  slug: 'payer-un-salaire',
  title: 'Payer un salaire',
  subtitle: 'Un seul versement par mois et par enseignant.',
  open: { to: '/finance?tab=salaries', label: 'Ouvrir Salaires' },
  steps: [
    {
      title: 'Ouvrez Finance, onglet « Salaires »',
      text: 'Cliquez sur « Payer le salaire » en face de l’enseignant.',
      shot: 'salaires-liste',
    },
    {
      title: 'Vérifiez le mois et le montant',
      text: 'Choisissez le mode de règlement, puis « Confirmer le paiement ».',
      shot: 'salaires-payer',
    },
  ],
}
