import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { mockDb, resetMockDb } from '../../mocks/db'
import { pupilsOf } from '../../mocks/rollover'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const ADMIN = 'admin@ecole-demo-a.test'
const PARENT = 'parent@ecole-demo-a.test'

beforeEach(() => resetMockDb({ latencyMs: 0 }))

const open = (email: string, path: string) => {
  seedMockSessionCookie(email)
  renderApp([path])
  return userEvent.setup()
}

const yearNamed = (label: string) =>
  mockDb.years.find((y) => y.school === SCHOOL_A_ID && y.label === label)!

/** Commence la préparation et va à l'étape demandée. */
async function startWizard(step?: string) {
  const user = open(ADMIN, '/settings?tab=general')
  await screen.findByText('2025-2026')
  await user.click(await screen.findByRole('button', { name: 'Nouvelle année scolaire' }))
  await screen.findByRole('heading', { name: 'Nouvelle année scolaire' })
  if (step) {
    await user.click(screen.getByRole('tab', { name: step }))
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: step })).toHaveAttribute('aria-selected', 'true'),
    )
  }
  return user
}

describe('Assistant de nouvelle année', () => {
  it('propose les dates décalées d’un an et ne crée rien avant la fin', async () => {
    const user = await startWizard()
    expect(await axe(document.body)).toHaveNoViolations()
    expect(screen.getByLabelText('Nom de l’année')).toHaveValue('2026-2027')
    expect(screen.getByLabelText('Début')).toHaveValue('2026-09-01')
    expect(screen.getByLabelText('Début de la séquence 1')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    await screen.findByText('Voulez-vous reproduire la liste des classes ?')
    expect(await axe(document.body)).toHaveNoViolations()
    await user.click(screen.getByRole('checkbox', { name: 'Garder CM2 B' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer et quitter' }))

    const banner = await screen.findByRole('region', { name: 'Préparation de 2026-2027' })
    await waitFor(() => expect(banner).toHaveTextContent('arrêtée à l’étape 2 sur 6 : Classes.'))
    expect(yearNamed('2026-2027')).toBeUndefined()

    await user.click(within(banner).getByRole('link', { name: 'Reprendre' }))
    expect(await screen.findByRole('checkbox', { name: 'Garder CM2 B' })).not.toBeChecked()
  })

  it('abandonne une préparation après confirmation', async () => {
    const user = await startWizard()
    await user.click(screen.getByRole('link', { name: '← Retour aux paramètres' }))
    await user.click(await screen.findByRole('button', { name: 'Abandonner' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Abandonner' }))
    await waitFor(() => expect(screen.queryByText('Préparation de 2026-2027')).toBeNull())
    expect(mockDb.yearPlans).toHaveLength(0)
  })

  it('refuse de quitter une étape dont une date manque', async () => {
    const user = await startWizard()
    await user.clear(screen.getByLabelText('Fin de la séquence 3'))
    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Donnez les deux dates de chaque séquence.',
    )
    expect(screen.getByRole('tab', { name: '1. Année' })).toHaveAttribute('aria-selected', 'true')
  })

  it('calcule la hausse, qu’on peut corriger classe par classe', async () => {
    const user = await startWizard('4. Pension')
    expect(await axe(document.body)).toHaveNoViolations()
    await user.click(screen.getByRole('radio', { name: 'Oui, avec une hausse' }))
    await user.type(screen.getByLabelText('Hausse'), '5')
    const cp1 = screen.getByLabelText('Pension de CP1 en 2026-2027')
    expect(cp1).toHaveValue((152_300).toLocaleString('fr-FR'))
    await user.clear(cp1)
    await user.type(cp1, '150000')
    await user.click(screen.getByRole('tab', { name: '6. Mise en route' }))
    await screen.findByText('Hausse de 5 %, 4 classes')
    expect(mockDb.yearPlans[0]!.answers.fee_amounts).toEqual([
      expect.objectContaining({ amount: 150_000 }),
    ])
  })

  it('signale un poste à pourvoir, puis rend ses cours à l’enseignant affecté', async () => {
    const user = await startWizard('3. Enseignants')
    expect(await axe(document.body)).toHaveNoViolations()
    await user.selectOptions(screen.getByLabelText('Anglais en CP1'), 'À pourvoir')
    expect(screen.getByText(/sans enseignant\. Ils réapparaîtront/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: '6. Mise en route' }))
    await user.click(await screen.findByRole('button', { name: 'Créer l’année 2026-2027' }))
    await screen.findByText('L’année 2026-2027 est créée.')
    expect(mockDb.vacantPosts).toContainEqual(expect.objectContaining({ section: 'EN' }))
  })

  it('bloque la création quand une classe est trop petite', async () => {
    const user = await startWizard('2. Classes')
    await user.clear(screen.getByLabelText('Places en CP2'))
    await user.type(screen.getByLabelText('Places en CP2'), '3')
    await user.click(screen.getByRole('tab', { name: '6. Mise en route' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/CP2 : \d+ élèves pour 3 places\./)
    expect(screen.getByRole('button', { name: 'Créer l’année 2026-2027' })).toBeDisabled()
    expect(await axe(document.body)).toHaveNoViolations()
  })
})

describe('Passage des élèves', () => {
  it('demande un motif pour admettre sous la moyenne', async () => {
    const user = await startWizard('5. Élèves')
    const input = screen.getByLabelText(/À partir de quelle moyenne/)
    await user.clear(input)
    await user.type(input, '20')
    await user.click(screen.getByRole('button', { name: 'Voir les élèves' }))
    const pupil = pupilsOf(mockDb.yearPlans[0]!).find((p) => p.average !== null)!
    const name = `${pupil.last_name} ${pupil.first_name}`
    await user.selectOptions(await screen.findByLabelText(`Décision pour ${name}`), 'Admis')

    const panel = screen.getByRole('complementary', { name: `Décision pour ${name}` })
    await user.click(within(panel).getByRole('button', { name: 'Garder cette décision' }))
    expect(within(panel).getByRole('alert')).toHaveTextContent('Écrivez pourquoi')
    await user.type(within(panel).getByLabelText(/Motif de l’admission/), 'Progrès nets')
    expect(await axe(document.body)).toHaveNoViolations()
    await user.click(within(panel).getByRole('button', { name: 'Garder cette décision' }))
    await waitFor(() =>
      expect(screen.queryByRole('complementary', { name: /^Décision/ })).toBeNull(),
    )
    expect(mockDb.yearPlans[0]!.decisions.get(pupil.student)).toMatchObject({
      outcome: 'ADMITTED',
      reason: 'Progrès nets',
    })
  })

  it('réinscrit, puis reprend plus tard les élèves restés à décider', async () => {
    const user = await startWizard('6. Mise en route')
    await user.click(screen.getByRole('button', { name: 'Créer l’année 2026-2027' }))
    await screen.findByText('L’année 2026-2027 est créée.')
    const year = yearNamed('2026-2027')
    const enrolled = () => mockDb.enrollments.filter((e) => e.academic_year === year.id).length
    const before = enrolled()
    expect(before).toBeGreaterThan(0)

    await user.click(await screen.findByRole('button', { name: 'Faire passer les élèves' }))
    await screen.findByRole('heading', { name: 'Faire passer les élèves' })
    await user.click(await screen.findByRole('button', { name: /^À décider/ }))
    const [first] = await screen.findAllByLabelText(/^Décision pour/)
    await user.selectOptions(first!, 'Redouble')
    await waitFor(() => expect(mockDb.yearPlans[0]!.decisions.size).toBe(1))
    await user.click(screen.getByRole('button', { name: 'Réinscrire les élèves décidés' }))
    expect(await screen.findByText(/^1 élève réinscrit en 2026-2027/)).toBeInTheDocument()
    expect(enrolled()).toBe(before + 1)
  })

  it('ne choisit plus de classe à la place d’un élève pas réinscrit', async () => {
    const user = await startWizard('5. Élèves')
    await user.click(screen.getByRole('radio', { name: /^Plus tard, quand/ }))
    await user.click(screen.getByRole('tab', { name: '6. Mise en route' }))
    await user.click(await screen.findByRole('radio', { name: 'Dès maintenant' }))
    await user.click(screen.getByRole('button', { name: 'Créer l’année 2026-2027' }))
    await screen.findByText('L’année 2026-2027 est créée et activée.')

    await user.click(screen.getByRole('link', { name: 'Élèves' }))
    await screen.findByRole('option', { name: /^2025-2026/ })
    await user.selectOptions(
      screen.getByLabelText('Filtrer par année scolaire'),
      yearNamed('2025-2026').id,
    )
    const [link] = await screen.findAllByRole('link', { name: 'Voir' })
    await user.click(link!)
    await user.click(await screen.findByRole('button', { name: 'Modifier le dossier' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Classe')).toHaveDisplayValue('Pas inscrit cette année')
  })
})

describe('Année passée chez le parent', () => {
  it('relit les résultats de l’an passé et ce qu’il reste à payer', async () => {
    const child = mockDb.enrollments.find((e) => e.academic_year === yearNamed('2024-2025').id)!
    const user = open(PARENT, `/parent/results?child=${child.student}`)
    await user.selectOptions(await screen.findByLabelText('Année scolaire'), '2024-2025, CP1')
    const annual = await screen.findByRole('region', { name: 'Résultat de l’année' })
    expect(annual).toHaveTextContent('de moyenne annuelle')
    expect(annual).toHaveTextContent('Redouble en CP1')
    expect(screen.getByText(/^Année terminée\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voir le détail' }))
    expect(await screen.findByText('Payée')).toBeInTheDocument()
    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('ne montre plus un impayé que l’école ne réclame plus', async () => {
    const year = yearNamed('2024-2025')
    const user = open(ADMIN, '/settings?tab=general')
    await user.click(await screen.findByRole('button', { name: 'Ne plus réclamer les impayés' }))
    await screen.findByText(/ne sont plus réclamés aux parents/)
    expect(year.debts_waived).toBe(true)
    expect(
      await screen.findByRole('button', { name: 'Réclamer à nouveau les impayés' }),
    ).toBeInTheDocument()
  })
})
