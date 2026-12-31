const FIRST_RETRY_MS = 5_000
const MAX_RETRY_MS = 5 * 60_000

/** 5 s, 10 s, 20 s... jusqu'à 5 min, avec un écart aléatoire pour ne pas tous revenir ensemble. */
export function retryDelay(attempts: number, random = Math.random()): number {
  const base = Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** Math.max(0, attempts - 1))
  return Math.round(base * (0.8 + random * 0.4))
}
