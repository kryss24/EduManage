import { describe, expect, it } from 'vitest'
import { getProvisionalAppreciation } from './gradeCalculations'
import {
  classifyInstallmentStatus,
  classifyOverallTuitionStatus,
  getLocalDateInTimezone,
} from './paymentStatus'

describe('Statuts de pension autour de minuit local et appréciations provisoires', () => {
  it('calcule les statuts payé, partiel, en retard autour de minuit local (Africa/Douala)', () => {
    // 22:45 UTC le 15/02 = 23:45 le 15/02 à Douala (UTC+1) -> avant minuit local
    const beforeLocalMidnight = new Date('2026-02-15T22:45:00Z')
    const dateBefore = getLocalDateInTimezone('Africa/Douala', beforeLocalMidnight)
    expect(dateBefore).toBe('2026-02-15')
    expect(classifyInstallmentStatus(40000, 20000, '2026-02-15', dateBefore)).toBe('PARTIAL')
    expect(classifyInstallmentStatus(40000, 0, '2026-02-15', dateBefore)).toBe('PENDING')

    // 23:15 UTC le 15/02 = 00:15 le 16/02 à Douala (UTC+1) -> après minuit local
    const afterLocalMidnight = new Date('2026-02-15T23:15:00Z')
    const dateAfter = getLocalDateInTimezone('Africa/Douala', afterLocalMidnight)
    expect(dateAfter).toBe('2026-02-16')
    expect(classifyInstallmentStatus(40000, 20000, '2026-02-15', dateAfter)).toBe('OVERDUE')
    expect(classifyInstallmentStatus(40000, 40000, '2026-02-15', dateAfter)).toBe('PAID')

    expect(classifyOverallTuitionStatus(true, 100000, 50000, ['PAID', 'OVERDUE'])).toBe('OVERDUE')
    expect(classifyOverallTuitionStatus(true, 150000, 0, ['PAID', 'PAID'])).toBe('PAID')
    expect(classifyOverallTuitionStatus(true, 50000, 100000, ['PAID', 'PARTIAL'])).toBe('PARTIAL')
    expect(classifyOverallTuitionStatus(false, 0, 0, [])).toBe('UNCONFIGURED')
  })

  it('attribue les appréciations provisoires par palier', () => {
    expect(getProvisionalAppreciation(null)).toBeNull()
    expect(getProvisionalAppreciation(17)).toBe('Excellent')
    expect(getProvisionalAppreciation(14.5)).toBe('Très bien')
    expect(getProvisionalAppreciation(12.25)).toBe('Bien')
    expect(getProvisionalAppreciation(10)).toBe('Assez bien')
    expect(getProvisionalAppreciation(8.5)).toBe('Passable')
    expect(getProvisionalAppreciation(6.75)).toBe('Insuffisant')
  })
})
