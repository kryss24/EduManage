import { describe, expect, it } from 'vitest'
import { resolveApiMode } from './env'

describe('resolveApiMode', () => {
  it('retourne mock par défaut hors production ou real si demandé', () => {
    expect(resolveApiMode('mock', false)).toBe('mock')
    expect(resolveApiMode('real', false)).toBe('real')
    expect(resolveApiMode(undefined, false)).toBe('mock')
  })

  it('refuse de démarrer en production avec VITE_API_MODE=mock', () => {
    expect(() => resolveApiMode('mock', true)).toThrow(/strictement interdit en production/i)
  })

  it('autorise VITE_API_MODE=real en production', () => {
    expect(resolveApiMode('real', true)).toBe('real')
  })

  it('autorise le mode demo explicite avec mocks pour les aperçus Vercel', () => {
    expect(resolveApiMode('mock', true, true)).toBe('mock')
    expect(resolveApiMode(undefined, true, true)).toBe('mock')
  })
})
