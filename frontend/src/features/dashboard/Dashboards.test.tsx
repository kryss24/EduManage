import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import type { AdminDashboardDto } from '../../api/types/dashboards'
import type { RecoveryReportDto } from '../../api/types/reports'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { formatLogDate } from './formatLogDate'

const PASSWORD = 'DemoPassword2026!'

async function headersFor(email: string) {
  const response = await fetch('/api/auth/login/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  const { access } = (await response.json()) as { access: string }
  return { Authorization: `Bearer ${access}` }
}

describe('Tableaux de bord', () => {
  it('montre la synthèse de l’école à la direction, avec les graphiques en tableau', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')
    const { container } = renderApp(['/dashboard'])

    await screen.findByRole('heading', { name: 'Tableau de bord' })
    expect(
      await screen.findByRole('img', { name: /^Moyenne de l’école : Séq\. 1 .*Séq\. 5 / }),
    ).toBeInTheDocument()
    expect(screen.getByText('Pension recouvrée')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: /^Situation des pensions : Soldée \d+/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: /^Élèves par moyenne : Moins de 10/ }),
    ).toBeInTheDocument()
    expect(
      within(
        screen.getByRole('table', { name: 'Avancement des notes par classe et par séquence' }),
      ).getAllByRole('row'),
    ).toHaveLength(7)
    expect(
      screen
        .getByRole('link', { name: 'Ouvrir : Notes de CE1 à valider, séquence 5' })
        .getAttribute('href'),
    ).toMatch(/^\/grades\?tab=validation&classroom=.+&sequence=.+/)
    expect(screen.getByText(/Séq\. 5, 2 classes sur 6/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Voir les impayés/ })).toHaveAttribute(
      'href',
      '/finance?tab=reports',
    )
    expect(screen.getByText('Notes de CP1 publiées, séquence 5')).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Afficher en tableau : Évolution de la moyenne' }),
    )
    const table = screen.getByRole('table', { name: 'Évolution de la moyenne' })
    expect(within(table).getAllByRole('row')).toHaveLength(6)
    expect(await axe(container)).toHaveNoViolations()

    // Une année sans données reste lisible
    const archived = mockDb.years.find((y) => y.label === '2024-2025')!
    mockDb.sequences = mockDb.sequences.filter((s) => s.academic_year !== archived.id)
    mockDb.classrooms = mockDb.classrooms.filter((c) => c.academic_year !== archived.id)
    await user.selectOptions(screen.getByLabelText('Année scolaire'), archived.id)
    await screen.findByText('La moyenne apparaîtra dès les premiers résultats publiés.')
  })

  it('montre à l’enseignant ce qu’il lui reste à saisir, classe par classe', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('enseignant.cp1.fr@ecole-demo-a.test')
    const { container } = renderApp(['/dashboard'])

    await screen.findByRole('heading', { name: 'Bonjour Carine' })
    expect(await screen.findByText('8 notes sur 150')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Continuer les notes de Mathématiques, CP1' })
    expect(link.getAttribute('href')).toMatch(/^\/grades\/entry\?subject=.+&sequence=.+/)
    expect(screen.getByRole('img', { name: /^Mathématiques : Séq\. 1 / })).toBeInTheDocument()
    // Pas les matières d'un autre enseignant
    expect(screen.queryByText('English')).not.toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    await user.click(screen.getByRole('tab', { name: 'CP2' }))
    expect(
      screen.getByRole('link', { name: 'Saisir les notes de Mathématiques, CP2' }),
    ).toBeInTheDocument()
  })

  it('affiche une erreur et permet de réessayer', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('/api/dashboards/admin/', () => HttpResponse.json({}, { status: 500 }), {
        once: true,
      }),
    )
    seedMockSessionCookie('admin@ecole-demo-a.test')
    renderApp(['/dashboard'])
    await screen.findByText(/Erreur serveur/)
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await screen.findByText('Pension recouvrée')
  })

  it('cloisonne les synthèses par rôle et par école, et reste cohérent avec Finance', async () => {
    const admin = await headersFor('admin@ecole-demo-a.test')
    const teacher = await headersFor('enseignant.cp1.fr@ecole-demo-a.test')
    const cashier = await headersFor('caisse@ecole-demo-a.test')
    const parent = await headersFor('parent@ecole-demo-a.test')
    const statusOf = async (path: string, headers: Record<string, string>) =>
      (await fetch(path, { headers })).status

    expect(await statusOf('/api/dashboards/admin/', teacher)).toBe(403)
    expect(await statusOf('/api/dashboards/admin/', cashier)).toBe(403)
    expect(await statusOf('/api/dashboards/admin/', parent)).toBe(403)
    expect(await statusOf('/api/dashboards/teacher/', admin)).toBe(403)

    const otherYear = mockDb.years.find((y) => y.school !== mockDb.users[1]!.schoolId)!
    expect(await statusOf(`/api/dashboards/admin/?academic_year=${otherYear.id}`, admin)).toBe(404)

    const dashboard = (await (
      await fetch('/api/dashboards/admin/', { headers: admin })
    ).json()) as AdminDashboardDto
    const recovery = (await (
      await fetch('/api/reports/recovery/', { headers: admin })
    ).json()) as RecoveryReportDto
    expect(dashboard.tuition.total_remaining).toBe(recovery.total_remaining)
    expect(dashboard.tuition.recovery_rate).toBe(recovery.overall_recovery_rate)

    // Les diagrammes racontent les mêmes chiffres que la synthèse
    const count = (rows: { students_count: number }[]) =>
      rows.reduce((sum, row) => sum + row.students_count, 0)
    expect(count(dashboard.tuition.statuses)).toBe(dashboard.students_count)
    expect(count(dashboard.headcounts)).toBe(dashboard.students_count)
    expect(dashboard.girls_count + dashboard.boys_count).toBe(dashboard.students_count)
    expect(dashboard.cash_flow).toHaveLength(10)
    expect(
      dashboard.cash_flow.reduce((sum, m) => sum + m.tuition_collected, 0),
    ).toBeLessThanOrEqual(dashboard.tuition.total_collected)

    // Journal : ni nom d'élève, ni montant
    const labels = dashboard.recent_activities.map((a) => a.label).join(' ')
    expect(labels).not.toMatch(/FCFA/)
    expect(mockDb.students.some((s) => labels.includes(s.last_name))).toBe(false)
  })

  it('écrit les dates du journal simplement', () => {
    const now = new Date(2026, 4, 12, 9)
    expect(formatLogDate(new Date(2026, 4, 12, 7).toISOString(), now)).toBe('Aujourd’hui')
    expect(formatLogDate(new Date(2026, 4, 11, 23).toISOString(), now)).toBe('Hier')
    expect(formatLogDate(new Date(2026, 4, 2).toISOString(), now)).toBe('2 mai')
    expect(formatLogDate(new Date(2025, 4, 2).toISOString(), now)).toBe('2 mai 2025')
  })
})
