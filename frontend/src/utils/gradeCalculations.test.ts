import { describe, expect, it } from 'vitest'
import {
  PROVISIONAL_PASS_THRESHOLD,
  classifyEntryStatus,
  computeProvisionalSubjectAverage,
  computeProvisionalWeightedAverage,
  formatGradeNumber,
  getProvisionalPassStatus,
  parseGradeInput,
} from './gradeCalculations'

describe('gradeCalculations', () => {
  it('valide les notes entre 0 et 20 par pas de 0,25 et accepte virgule ou point', () => {
    expect(parseGradeInput('')).toEqual({ valid: true, value: null })
    expect(parseGradeInput('0')).toEqual({ valid: true, value: 0 })
    expect(parseGradeInput('20')).toEqual({ valid: true, value: 20 })
    expect(parseGradeInput('14,5')).toEqual({ valid: true, value: 14.5 })
    expect(parseGradeInput('12.75')).toEqual({ valid: true, value: 12.75 })
    expect(parseGradeInput('9,25')).toEqual({ valid: true, value: 9.25 })

    expect(parseGradeInput('-0.5').valid).toBe(false)
    expect(parseGradeInput('20,25').valid).toBe(false)
    expect(parseGradeInput('14,3').valid).toBe(false)
    expect(parseGradeInput('abc').valid).toBe(false)
  })

  it('calcule la moyenne provisoire avec notes vides ou partielles et applique le seuil 10/20', () => {
    expect(PROVISIONAL_PASS_THRESHOLD).toBe(10)
    expect(computeProvisionalSubjectAverage([])).toBeNull()
    expect(computeProvisionalSubjectAverage([null, null])).toBeNull()
    expect(computeProvisionalSubjectAverage([12, null, 15, null])).toBe(13.5)

    expect(
      computeProvisionalWeightedAverage([
        { value: 14, coefficient: 3 },
        { value: null, coefficient: 2 },
        { value: 10, coefficient: 1 },
      ]),
    ).toBe(13)
    expect(computeProvisionalWeightedAverage([{ value: null, coefficient: 3 }])).toBeNull()

    expect(getProvisionalPassStatus(null)).toBeNull()
    expect(getProvisionalPassStatus(9.75)).toBe('FAIL')
    expect(getProvisionalPassStatus(10)).toBe('PASS')

    expect(classifyEntryStatus(0, 15)).toBe('NOT_STARTED')
    expect(classifyEntryStatus(8, 15)).toBe('PARTIAL')
    expect(classifyEntryStatus(15, 15)).toBe('COMPLETE')

    expect(formatGradeNumber(14.5)).toBe('14,5')
    expect(formatGradeNumber(null)).toBe('—')
  })
})
