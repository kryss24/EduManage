export interface PasswordStrength {
  score: number
  label: string
  colorClass: string
}

export function computePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: 'Saisissez un mot de passe', colorClass: 'bg-gray-200' }
  }
  let score = 0
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1

  if (score <= 1) return { score: 25, label: 'Faible', colorClass: 'bg-red-500' }
  if (score <= 2) return { score: 55, label: 'Moyen', colorClass: 'bg-amber-500' }
  if (score === 3) return { score: 80, label: 'Bon', colorClass: 'bg-emerald-500' }
  return { score: 100, label: 'Fort', colorClass: 'bg-[var(--color-success)]' }
}
