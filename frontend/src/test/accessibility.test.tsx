import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../mocks/db'
import { renderApp, seedMockSessionCookie } from './renderApp'

const ADMIN = 'admin@ecole-demo-a.test'
const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const PARENT = 'parent@ecole-demo-a.test'

const schoolAId = () => mockDb.users.find((u) => u.email === ADMIN)!.schoolId
const cp1Id = () =>
  mockDb.classrooms.find((c) => c.name === 'CP1' && c.school === schoolAId())!.id

const SCREENS: [string, string, () => string][] = [
  ['Classes', ADMIN, () => '/classrooms'],
  ['Fiche classe', ADMIN, () => `/classrooms/${cp1Id()}`],
  ['Élèves', ADMIN, () => '/students'],
  [
    'Fiche élève',
    ADMIN,
    () => `/students/${mockDb.enrollments.find((e) => e.classroom === cp1Id())!.student}`,
  ],
  ['Enseignants', ADMIN, () => '/teachers'],
  [
    'Fiche enseignant',
    ADMIN,
    () => `/teachers/${mockDb.teachers.find((t) => t.school === schoolAId())!.id}`,
  ],
  ['Matières', ADMIN, () => '/subjects'],
  ['Notes', ADMIN, () => '/grades'],
  ['Validation des notes', ADMIN, () => '/grades?tab=validation'],
  ['Finance', ADMIN, () => '/finance'],
  ['Impayés', ADMIN, () => '/finance?tab=reports'],
  ['Bilan', ADMIN, () => '/finance?tab=balance'],
  ['Paramètres', ADMIN, () => '/settings'],
  ['Paramètres, identité', ADMIN, () => '/settings?tab=identity'],
  ['Paramètres, notes', ADMIN, () => '/settings?tab=grades'],
  ['Paramètres, pension', ADMIN, () => '/settings?tab=payments'],
  ['Paramètres, parents', ADMIN, () => '/settings?tab=parents'],
  ['Paramètres, année', ADMIN, () => '/settings?tab=general'],
  ['Paramètres, modèles', ADMIN, () => '/settings?tab=templates'],
  ['Paramètres, tableaux d’honneur', ADMIN, () => '/settings?tab=honor-rolls'],
  [
    'Modèle de document',
    ADMIN,
    () => `/settings/templates/${mockDb.documentTemplates[0]!.id}`,
  ],
  ['Cartes d’élève', ADMIN, () => `/students/cards?classroom=${cp1Id()}`],
  ['Tableaux d’honneur', ADMIN, () => `/grades/honor-rolls?classroom=${cp1Id()}`],
  ['Emploi du temps', ADMIN, () => `/timetable?classroom=${cp1Id()}`],
  ['Emploi du temps, semaine', ADMIN, () => `/timetable?classroom=${cp1Id()}&date=2027-01-13`],
  ['Absences', ADMIN, () => '/attendance'],
  ['Motifs des parents', ADMIN, () => '/attendance?tab=reasons'],
  ['Appels du jour', ADMIN, () => '/attendance?tab=roll-calls'],
  ['Arrivées des enseignants', ADMIN, () => '/attendance?tab=teachers'],
  ['Paramètres, pointage', ADMIN, () => '/settings?tab=check-in'],
  ['Affiches des salles', ADMIN, () => '/settings/room-qr'],
  ['Paramètres, présences', ADMIN, () => '/settings?tab=attendance'],
  ['Paramètres, horaires', ADMIN, () => '/settings?tab=schedule'],
  ['Mots aux parents', ADMIN, () => '/notices'],
  ['Demandes des parents', ADMIN, () => '/support-requests'],
  ['Mon compte', ADMIN, () => '/account'],
  ['Mes classes', TEACHER, () => '/my-classes'],
  ['Mes cours', TEACHER, () => '/my-lessons'],
  ['Pointer mon arrivée', TEACHER, () => '/check-in'],
  ['Mes salaires', TEACHER, () => '/my-salaries'],
  ['Notes, enseignant', TEACHER, () => '/grades'],
  ['Mots, enseignant', TEACHER, () => '/notices'],
  ['Accueil parent', PARENT, () => '/parent'],
  ['Emploi du temps, parent', PARENT, () => '/parent/timetable'],
  ['Absences, parent', PARENT, () => '/parent/attendance'],
  ['Assistance parent', PARENT, () => '/parent/support'],
  [
    'Demande suivie, parent',
    PARENT,
    () => `/parent/support?request=${mockDb.supportRequests[1]!.id}`,
  ],
  ['Notifications parent', PARENT, () => '/parent/notifications'],
  ['Profil parent', PARENT, () => '/parent/profile'],
]

describe('Accessibilité des écrans principaux (axe)', () => {
  it.each(SCREENS)('%s : aucune violation', async (_name, email, path) => {
    seedMockSessionCookie(email)
    const { container } = renderApp([path()])
    await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(container.textContent).not.toMatch(/Chargement/))
    expect(container.textContent).not.toMatch(/introuvable|accès refusé/i)
    expect(await axe(container)).toHaveNoViolations()
  })
})
