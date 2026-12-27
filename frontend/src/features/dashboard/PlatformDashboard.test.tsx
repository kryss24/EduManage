import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { PlatformSchoolDto, PlatformStep } from '../../api/types/platform'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { activation, STEPS, turningPoint } from './platform/insights'

const region = (name: string) => screen.findByRole('region', { name })

describe('Vue globale du super administrateur', () => {
  beforeEach(() => seedMockSessionCookie('superadmin@edumanage.test'))

  it('montre toutes les écoles d’abord, puis ouvre celle qu’on choisit', async () => {
    const user = userEvent.setup()
    const { container } = renderApp(['/dashboard'])
    const schools = await region('Écoles')
    expect(within(schools).getAllByRole('heading', { level: 3 })).toHaveLength(mockDb.schools.length)
    expect(screen.getByText('Élèves inscrits')).toBeInTheDocument()
    // Aucun nom de personne : des chiffres et des écoles seulement
    const text = container.textContent ?? ''
    expect(mockDb.students.some((s) => text.includes(`${s.first_name} ${s.last_name}`))).toBe(false)
    expect(await axe(container)).toHaveNoViolations()

    const first = within(schools).getAllByRole('button', { name: /^Ouvrir / })[0]!
    await user.click(first)
    expect(await screen.findByText('Pension recouvrée')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Sélecteur d'école"), '')
    expect(await region('Écoles')).toBeInTheDocument()
  })

  it('signale une école à l’étroit', async () => {
    const [school] = mockDb.schools
    school!.plan = 'STARTER'
    const year = mockDb.years.find((y) => y.school === school!.id && y.is_active)!
    const sample = mockDb.classrooms.find((c) => c.academic_year === year.id)!
    while (mockDb.classrooms.filter((c) => c.academic_year === year.id).length < 6) {
      mockDb.classrooms.push({ ...sample, id: crypto.randomUUID() })
    }
    renderApp(['/dashboard'])
    expect(await within(await region('Écoles à appeler')).findByText(/classes sur 6 permises/)).toBeInTheDocument()
  })

  it('garde les paramètres globaux à part de ceux d’une école', async () => {
    const user = userEvent.setup()
    renderApp(['/settings'])
    expect(await screen.findByRole('heading', { name: 'Paramètres globaux' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Établissement' })).not.toBeInTheDocument()

    const [school] = mockDb.schools
    await user.selectOptions(await screen.findByLabelText("Sélecteur d'école"), school!.id)
    // Choisir une école ne fait pas quitter les réglages globaux
    expect(screen.getByRole('tab', { name: 'Licences' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: `Régler ${school!.name}` }))
    expect(await screen.findByRole('tab', { name: 'Établissement' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Licences' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Retour aux paramètres globaux' }))
    expect(await screen.findByRole('tab', { name: 'Licences' })).toBeInTheDocument()
  })

  it('repère les écoles arrêtées et l’étape qui fait rester', async () => {
    renderApp(['/dashboard'])
    const list = within(await region('Écoles à appeler'))
    const stuck = list.getByText('[DEMO] École Le Baobab').closest('li')!
    expect(stuck).toHaveTextContent('ne s’en sert plus depuis 29 jours')
    expect(stuck).toHaveTextContent('s’est arrêtée avant : première classe créée')
    // Arrivée il y a deux jours : on lui laisse le temps
    expect(list.queryByText('[DEMO] École La Colombe')?.closest('li')).not.toHaveTextContent('arrêtée')
    expect(screen.getByText(/une piste, à confirmer à partir de 20/)).toBeInTheDocument()

    const school = (id: number, isUsed: boolean, done: PlatformStep[]): PlatformSchoolDto => ({
      ...({ id: String(id), is_active: true, created_at: '2026-01-01T00:00:00Z' } as PlatformSchoolDto),
      last_activity_at: isUsed ? '2026-03-01T00:00:00Z' : '2026-01-05T00:00:00Z',
      steps: Object.fromEntries(
        STEPS.map(({ key }) => [key, done.includes(key) ? '2026-01-04T00:00:00Z' : null]),
      ) as PlatformSchoolDto['steps'],
    })
    const steps = activation(
      [
        school(1, true, ['classrooms', 'grades']),
        school(2, true, ['classrooms', 'grades']),
        school(3, false, ['classrooms']),
        school(4, false, []),
      ],
      Date.parse('2026-03-02T00:00:00Z'),
    )
    expect(turningPoint(steps)).toMatchObject({
      key: 'grades',
      reached: 2,
      medianDays: 3,
      inUseWith: 100,
      inUseWithout: 0,
    })
  })

  it('reste interdite à la direction', async () => {
    const admin = mockDb.users.find((u) => u.email === 'admin@ecole-demo-a.test')!
    const response = await fetch('/api/dashboards/platform/', {
      headers: { Authorization: `Bearer mock-access-::${admin.id}::1` },
    })
    expect(response.status).toBe(403)
  })
})
