export type ApiMode = 'mock' | 'real'

export function resolveApiMode(
  rawMode: string | undefined = import.meta.env.VITE_API_MODE,
  isProd: boolean = import.meta.env.PROD,
  isDemo: boolean = import.meta.env.MODE === 'demo',
): ApiMode {
  if (isDemo) {
    return rawMode === 'real' ? 'real' : 'mock'
  }
  if (isProd) {
    if (rawMode === 'mock') {
      throw new Error(
        'Configuration invalide : VITE_API_MODE=mock est strictement interdit en production.',
      )
    }
    return 'real'
  }
  return rawMode === 'real' ? 'real' : 'mock'
}
